import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAddStoryCard } from '../hooks/useAddStoryCard';
import { useFriendList } from '../hooks/useFriendList';
import StoryCardForm from '../components/storycard/StoryCardForm';

const AddStoryCard = () => {
  const navigate = useNavigate();
  const addProps = useAddStoryCard();
  const { friendList } = useFriendList();

  if (addProps.loading) {
    return <div className="text-white text-center mt-20 font-bold">⌛ Đang tải...</div>;
  }

  return (
    <StoryCardForm
      mode="add"
      {...addProps}
      friendList={friendList}
      onCancel={() => navigate('/manage-storycards')}
    />
  );
};

export default AddStoryCard;