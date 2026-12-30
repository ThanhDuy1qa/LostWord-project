// src/App.jsx
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { IS_ADMIN_ENABLED } from './config/api'; // Sửa lại đường dẫn nếu file api.js nằm ở thư mục khác
import Navbar from './components/Navbar';
import FloatingButtons from './components/FloatingButtons';
import Home from './pages/Home';
import FriendList from './pages/FriendList';
import StoryCardList from './pages/StoryCardList';
import AddStoryCard from './pages/AddStoryCard';
import AdminDashboard from './pages/AdminDashboard';
import AddCharacter from './pages/AddCharacter';
import Footer from './components/Footer';
import ManageCharacters from './pages/ManageCharacters';
import EditStoryCard from './pages/EditStoryCard';
import ManageStoryCards from './pages/ManageStoryCards';
import StoryCardDetail from './pages/StoryCardDetail';

import EditCharacter from './pages/EditCharacter';     
import EditFriendDetail from './pages/EditFriendDetail'; 
import FriendDetail from './pages/FriendDetail';
import DamageCalculatorPage from './pages/DamageCalculatorPage';
import SpeedCalculatorPage from './pages/SpeedCalculator';
import FriendSearch from './pages/FriendSearch';

function App() {
  return (
    <Router>
      <div className="flex flex-col min-h-screen bg-[#0f0f12]">
        <Navbar />
        <FloatingButtons />

        <main className="flex-grow">
          <Routes>
            {/* Các trang công khai */}
            <Route path="/" element={<Home />} />
            <Route path="/characters" element={<FriendList />} />
            <Route path="/storycards" element={<StoryCardList />} />
            <Route path="/friend/:universe/:nameSlug" element={<FriendDetail />} />
            <Route path="/friend/:id" element={<FriendDetail />} />
            <Route path="/storycard/:id" element={<StoryCardDetail />} />
            <Route path="/damage-calculator" element={<DamageCalculatorPage friendList="{friends}" />} />
            <Route path="/speed-calculator" element={<SpeedCalculatorPage/>} />
            <Route path="/friend-search" element={<FriendSearch />} />

            {/* Các trang quản trị: Chỉ đăng ký khi IS_ADMIN_ENABLED = true */}
            {IS_ADMIN_ENABLED && (
              <>
                <Route path="/admin" element={<AdminDashboard />} /> 
                <Route path="/add-storycard" element={<AddStoryCard />} />
                <Route path="/add-character" element={<AddCharacter />} />

                <Route path="/manage-characters" element={<ManageCharacters />} />
                <Route path="/manage-friend-details" element={<ManageCharacters />} />

                <Route path="/edit-character/:id" element={<EditCharacter />} />
                <Route path="/edit-friend-detail/:id" element={<EditFriendDetail />} />

                <Route path="/manage-storycards" element={<ManageStoryCards />} />
                <Route path="/edit-storycard/:id" element={<EditStoryCard />} />
              </>
            )}

            {/* Nếu người dùng gõ tay link /admin hay /edit-... trên web public -> đẩy về trang chủ */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        
        <Footer />
      </div>
    </Router>
  );
}

export default App;