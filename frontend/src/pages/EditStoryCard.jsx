import React from 'react';
import { useEditStoryCard } from '../hooks/useEditStoryCard';
import { useFriendList } from '../hooks/useFriendList';
import StoryCardForm from '../components/storycard/StoryCardForm';

const EditStoryCard = () => {
  const editProps = useEditStoryCard();
  const { friendList } = useFriendList();

  if (editProps.loading) {
    return <div className="text-white text-center mt-20 font-bold">⌛ Đang tải dữ liệu thẻ...</div>;
  }

  return (
    <StoryCardForm
      mode="edit"
      {...editProps}
      friendList={friendList}
      onCancel={() => editProps.navigate('/manage-storycards')}
    />
  );
};

export default EditStoryCard;