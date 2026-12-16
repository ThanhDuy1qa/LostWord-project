const decodedUrls = new Set();

/**
 * Tải trước và giải mã bất đồng bộ ảnh vào bộ nhớ GPU khi người dùng rê chuột,
 * giúp mở trang chi tiết hoặc chuyển tab hiển thị ảnh tức thì không độ trễ.
 */
export const preloadAndDecodeImage = (url) => {
  if (!url || typeof url !== 'string' || decodedUrls.has(url)) return;
  decodedUrls.add(url);

  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  if (typeof img.decode === 'function') {
    img.decode().catch(() => {
      // Bỏ qua nếu ảnh lỗi hoặc bị hủy giữa chừng
    });
  }
};