const pool = require('../config/db');
const fs = require('fs').promises;
const path = require('path');

// 🌟 Đường dẫn thư mục ảnh Story Card
const STORYCARD_DIR = path.join(__dirname, '../../frontend/public/image/storycard');

// 🛠️ Hàm phụ: Xử lý đường dẫn file .webp an toàn (tránh Path Traversal)
const getWebpPath = (imageUrl) => {
  if (!imageUrl) return null;
  const fileName = path.basename(imageUrl);
  const hasWebp = fileName.toLowerCase().endsWith('.webp');
  const finalFileName = hasWebp ? fileName : `${fileName}.webp`;
  return path.join(STORYCARD_DIR, finalFileName);
};

let storyCardsCache = null;
const invalidateStoryCardsCache = () => {
  storyCardsCache = null;
};

// 1. Lấy toàn bộ danh sách Story Card (có cache RAM + thu gọn cột bảng effect)
const getAllStoryCards = async (req, res) => {
  if (storyCardsCache) {
    return res.status(200).json(storyCardsCache);
  }

  try {
    const [[cards], [baseEffects], [luckEffects], [normalStats], [exStats]] = await Promise.all([
      pool.query('SELECT * FROM storycard ORDER BY sort_order ASC, storycard_id ASC'),
      pool.query(`
        SELECT sce.*, eff.*
        FROM storycardeffect sce
        LEFT JOIN effect eff ON sce.effect_code = eff.effect_code
      `),
      pool.query(`
        SELECT scle.*, eff.*
        FROM storycardluckeffect scle
        LEFT JOIN effect eff ON scle.effect_code = eff.effect_code
        ORDER BY scle.luck_group ASC
      `),
      pool.query('SELECT * FROM storycardstat'),
      pool.query('SELECT * FROM storycardexstat')
    ]);
    const effectsMap = {};
    for (const eff of baseEffects) {
      if (!effectsMap[eff.storycard_id]) effectsMap[eff.storycard_id] = [];
      effectsMap[eff.storycard_id].push({ ...eff, luck_group: 0, is_luck: false });
    }
    for (const eff of luckEffects) {
      if (!effectsMap[eff.storycard_id]) effectsMap[eff.storycard_id] = [];
      effectsMap[eff.storycard_id].push({ ...eff, is_luck: true });
    }

    const statsMap = {};
    for (const st of normalStats) {
      statsMap[st.storycard_id] = { is_random: false, data: st };
    }
    for (const ex of exStats) {
      statsMap[ex.storycard_id] = { is_random: true, data: ex };
    }

    const enrichedCards = cards.map((card) => {
      const cardEffects = effectsMap[card.storycard_id] || [];
      return {
        ...card,
        is_luck: cardEffects.some((e) => e.is_luck),
        effects: cardEffects,
        stats: statsMap[card.storycard_id] || null
      };
    });

    storyCardsCache = enrichedCards;
    res.status(200).json(enrichedCards);
  } catch (error) {
    console.error("Lỗi Database StoryCard:", error.sqlMessage || error);
    res.status(500).json({ error: "Không thể lấy dữ liệu Story Card" });
  }
};
// Hàm dùng chung để lưu Effects và Stats cho Story Card
const saveStoryCardRelations = async (connection, storycardId, effects, stats) => {
  if (effects && Array.isArray(effects)) {
    await Promise.all([
      connection.query('DELETE FROM storycardeffect WHERE storycard_id = ?', [storycardId]),
      connection.query('DELETE FROM storycardluckeffect WHERE storycard_id = ?', [storycardId])
    ]);

    const baseEffectsToSave = effects.filter(e => e.effect_code && (!e.luck_group || e.luck_group === 0));
    const luckEffectsToSave = effects.filter(e => e.effect_code && e.luck_group > 0);

    if (baseEffectsToSave.length > 0) {
      const baseValues = baseEffectsToSave.map(e => [
        storycardId,
        e.effect_code,
        e.direction || 'UP',
        parseFloat(e.value) || 0,
        e.target || 'SELF',
        parseInt(e.duration, 10) || 1,
        e.role_lock || 'ALL',
        e.tag || null,
        e.character_lock || null
      ]);
      await connection.query(
        'INSERT INTO storycardeffect (storycard_id, effect_code, direction, value, target, duration, role_lock, tag, character_lock) VALUES ?',
        [baseValues]
      );
    }

    if (luckEffectsToSave.length > 0) {
      const luckValues = luckEffectsToSave.map(e => [
        storycardId,
        e.luck_group,
        e.effect_code,
        e.direction || 'UP',
        parseFloat(e.value) || 0,
        e.target || 'SELF',
        parseInt(e.duration, 10) || 1,
        e.role_lock || 'ALL',
        e.tag || null,
        e.character_lock || null
      ]);
      await connection.query(
        'INSERT INTO storycardluckeffect (storycard_id, luck_group, effect_code, direction, value, target, duration, role_lock, tag, character_lock) VALUES ?',
        [luckValues]
      );
    }
  }

  if (stats) {
    const { is_random, stat1, stat2, normal_stats } = stats;

    if (is_random) {
      await connection.query('DELETE FROM storycardstat WHERE storycard_id = ?', [storycardId]);
      await connection.query(`
        INSERT INTO storycardexstat (storycard_id, stat1_type, stat1_min, stat1_max, stat2_type, stat2_min, stat2_max)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE 
          stat1_type=VALUES(stat1_type), stat1_min=VALUES(stat1_min), stat1_max=VALUES(stat1_max),
          stat2_type=VALUES(stat2_type), stat2_min=VALUES(stat2_min), stat2_max=VALUES(stat2_max)
      `, [storycardId, stat1?.type || '', stat1?.min || 0, stat1?.max || 0, stat2?.type || '', stat2?.min || 0, stat2?.max || 0]);
    } else {
      await connection.query('DELETE FROM storycardexstat WHERE storycard_id = ?', [storycardId]);
      const { hp = 0, yin_atk = 0, yang_atk = 0, yin_def = 0, yang_def = 0, agility = 0 } = normal_stats || {};
      await connection.query(`
        INSERT INTO storycardstat (storycard_id, hp, yin_atk, yang_atk, yin_def, yang_def, agility)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE 
          hp=VALUES(hp), yin_atk=VALUES(yin_atk), yang_atk=VALUES(yang_atk),
          yin_def=VALUES(yin_def), yang_def=VALUES(yang_def), agility=VALUES(agility)
      `, [storycardId, hp, yin_atk, yang_atk, yin_def, yang_def, agility]);
    }
  }
};

// 2. Thêm Story Card mới
const addStoryCard = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { name, rarity, type, image_url, effects, stats } = req.body;

    await connection.beginTransaction();

    const [result] = await connection.query(
      'INSERT INTO storycard (name, rarity, type, image_url) VALUES (?, ?, ?, ?)',
      [name, rarity, type, image_url]
    );
    const newStorycardId = result.insertId;

    await saveStoryCardRelations(connection, newStorycardId, effects, stats);

    await connection.commit();
    invalidateStoryCardsCache();
    res.status(201).json({ message: "Thêm thẻ thành công!", storycard_id: newStorycardId });
  } catch (error) {
    await connection.rollback();
    console.error("Lỗi thêm StoryCard:", error);
    res.status(500).json({ error: "Lỗi server khi thêm dữ liệu" });
  } finally {
    connection.release();
  }
};

// 3. Lấy thông tin Chỉ số (Stats) của Story Card
const getStoryCardStats = async (req, res) => {
  try {
    const { id } = req.params;
    if (storyCardsCache) {
      const cached = storyCardsCache.find((c) => String(c.storycard_id) === String(id));
      if (cached) {
        return res.status(200).json(cached.stats || { is_random: false, data: null });
      }
    }
    const [[exStats], [normalStats]] = await Promise.all([
      pool.query('SELECT * FROM storycardexstat WHERE storycard_id = ?', [id]),
      pool.query('SELECT * FROM storycardstat WHERE storycard_id = ?', [id])
    ]);

    if (exStats.length > 0) {
      return res.status(200).json({ is_random: true, data: exStats[0] });
    }
    return res.status(200).json({ is_random: false, data: normalStats.length > 0 ? normalStats[0] : null });
  } catch (error) { 
    console.error("Lỗi lấy StoryCard Stats:", error);
    res.status(500).json({ error: "Lỗi lấy Stat" }); 
  }
};

// 4. Cập nhật thông tin Story Card
// 4. Cập nhật thông tin Story Card
const updateStoryCard = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { id } = req.params;
    const { name, rarity, type, image_url, effects, stats } = req.body;

    await connection.beginTransaction();

    const [oldRecords] = await connection.query(
      'SELECT image_url FROM storycard WHERE storycard_id = ?',
      [id]
    );
    if (oldRecords.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: "Không tìm thấy thẻ" });
    }

    await connection.query(
      'UPDATE storycard SET name = ?, rarity = ?, type = ?, image_url = ? WHERE storycard_id = ?',
      [name, rarity, type, image_url, id]
    );

    await saveStoryCardRelations(connection, id, effects, stats);

    await connection.commit();
    invalidateStoryCardsCache();

    const oldImageUrl = oldRecords[0].image_url;
    if (oldImageUrl && image_url && oldImageUrl !== image_url) {
      const oldFilePath = getWebpPath(oldImageUrl);
      const newFilePath = getWebpPath(image_url);
      if (oldFilePath && newFilePath) {
        try {
          await fs.access(oldFilePath);
          await fs.rename(oldFilePath, newFilePath);
        } catch (fsError) {
          console.warn("Không tìm thấy file ảnh cũ để đổi tên:", fsError.message);
        }
      }
    }

    res.status(200).json({ message: "Cập nhật thành công!" });
  } catch (error) {
    await connection.rollback();
    console.error("Lỗi cập nhật thẻ:", error);
    res.status(500).json({ error: "Lỗi cập nhật thẻ" });
  } finally {
    connection.release();
  }
};
// 5. Cập nhật thứ tự sắp xếp
const updateSortOrder = async (req, res) => {
  try {
    await pool.query('UPDATE storycard SET sort_order = ? WHERE storycard_id = ?', [req.body.sort_order, req.params.id]);
    invalidateStoryCardsCache();
    res.status(200).json({ message: "Đã cập nhật" });
  } catch (error) { 
    console.error("Lỗi cập nhật sort_order:", error);
    res.status(500).json({ error: "Lỗi cập nhật thứ tự" }); 
  }
};

// 6. Xóa Story Card
const deleteStoryCard = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { id } = req.params;

    await connection.beginTransaction();

    const [oldRecords] = await connection.query(
      'SELECT image_url FROM storycard WHERE storycard_id = ?',
      [id]
    );

    if (oldRecords.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: "Không tìm thấy Story Card để xóa." });
    }

    await Promise.all([
      connection.query('DELETE FROM storycardeffect WHERE storycard_id = ?', [id]),
      connection.query('DELETE FROM storycardluckeffect WHERE storycard_id = ?', [id]),
      connection.query('DELETE FROM storycardstat WHERE storycard_id = ?', [id]),
      connection.query('DELETE FROM storycardexstat WHERE storycard_id = ?', [id])
    ]);

    await connection.query('DELETE FROM storycard WHERE storycard_id = ?', [id]);

    await connection.commit();
    invalidateStoryCardsCache();

    if (oldRecords[0].image_url) {
      const filePath = getWebpPath(oldRecords[0].image_url);
      if (filePath) {
        try {
          await fs.access(filePath);
          await fs.unlink(filePath);
          console.log(`Đã xóa file ảnh: ${filePath}`);
        } catch (fileErr) {
          console.warn(`Không thể xóa file ảnh: ${filePath}`);
        }
      }
    }

    res.status(200).json({ message: "Xóa Story Card thành công!" });
  } catch (error) {
    await connection.rollback();
    console.error("Lỗi xóa Story Card:", error);
    res.status(500).json({ error: "Lỗi server khi xóa dữ liệu Story Card." });
  } finally {
    connection.release();
  }
};

// 7. Lấy danh mục Effect
const getEffectDictionary = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM effect ORDER BY effect_group, effect_name');
    res.status(200).json(rows);
  } catch (error) { 
    console.error("Lỗi lấy Effect Dictionary:", error);
    res.status(500).json({ error: "Lỗi lấy danh sách Effect" }); 
  }
};

// 8. Lấy danh sách hiệu ứng của một Story Card
const getStoryCardEffects = async (req, res) => {
  try {
    const { id } = req.params;
    if (storyCardsCache) {
      const cached = storyCardsCache.find((c) => String(c.storycard_id) === String(id));
      if (cached) {
        return res.status(200).json(Array.isArray(cached.effects) ? cached.effects : []);
      }
    }
    const baseQuery = `
      SELECT sce.*, eff.* 
      FROM storycardeffect sce
      LEFT JOIN effect eff ON sce.effect_code = eff.effect_code
      WHERE sce.storycard_id = ?
    `;

    const luckQuery = `
      SELECT scle.*, eff.* 
      FROM storycardluckeffect scle
      LEFT JOIN effect eff ON scle.effect_code = eff.effect_code
      WHERE scle.storycard_id = ?
      ORDER BY scle.luck_group ASC
    `;

    const [[baseEffects], [luckEffects]] = await Promise.all([
      pool.query(baseQuery, [id]),
      pool.query(luckQuery, [id])
    ]);
    
    const combinedEffects = [
      ...baseEffects.map(e => ({ ...e, luck_group: 0 })),
      ...luckEffects
    ];
    
    res.status(200).json(combinedEffects);
  } catch (error) { 
    console.error("Lỗi lấy hiệu ứng thẻ:", error);
    res.status(500).json({ error: "Lỗi lấy hiệu ứng thẻ" }); 
  }
};

// 9. Lấy chi tiết một Story Card theo ID
const getStoryCardById = async (req, res) => {
  try {
    const { id } = req.params;
    if (storyCardsCache) {
      const cached = storyCardsCache.find((c) => String(c.storycard_id) === String(id));
      if (cached) {
        const { effects, stats, ...cardData } = cached;
        return res.status(200).json(cardData);
      }
    }
    const [rows] = await pool.query('SELECT * FROM storycard WHERE storycard_id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: "Không tìm thấy Story Card" });
    }
    res.status(200).json(rows[0]);
  } catch (error) {
    console.error("Lỗi lấy chi tiết Story Card:", error);
    res.status(500).json({ error: "Lỗi server khi lấy dữ liệu Story Card" });
  }
};

module.exports = { 
  getAllStoryCards, 
  addStoryCard, 
  updateStoryCard, 
  updateSortOrder, 
  deleteStoryCard,
  getEffectDictionary, 
  getStoryCardEffects, 
  getStoryCardStats, 
  getStoryCardById 
};