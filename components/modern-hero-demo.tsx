import { HeroCollage } from '@/components/ui/modern-hero-section';

export default function HeroCollageDemo() {
  const stats = [
    { value: '1.857+', label: 'Data Wisata Kaggle' },
    { value: '3 API', label: 'Gemini, Destinasi, Cuaca' },
    { value: 'Realtime', label: 'Planner dari Input User' }
  ];

  const travelImages = [
    'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=700&q=80',
    'https://images.unsplash.com/photo-1527631746610-bca00a040d60?auto=format&fit=crop&w=500&q=80',
    'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=500&q=80',
    'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1552733407-5d5c46c3bb3b?auto=format&fit=crop&w=500&q=80',
    'https://images.unsplash.com/photo-1537953773345-d172ccf13cf1?auto=format&fit=crop&w=500&q=80',
    'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?auto=format&fit=crop&w=500&q=80'
  ];

  return (
    <div className="w-full">
      <HeroCollage
        title={
          <>
            Rancang itinerary cerdas bersama{' '}
            <span className="text-blue-600">AI Travel Planner</span>
          </>
        }
        subtitle="Dapatkan rekomendasi destinasi, estimasi biaya, dan jadwal perjalanan yang dipersonalisasi dari input user, data wisata, cuaca, dan AI."
        stats={stats}
        images={travelImages}
      />
    </div>
  );
}
