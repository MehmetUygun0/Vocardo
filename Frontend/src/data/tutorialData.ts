import { DailyWordCard } from '@/src/types/auth';
import { getUserStorageKey } from '@/src/utils/formatters';

const GUIDED_TUTORIAL_PENDING_KEY_PREFIX = 'guided_tutorial_pending_v1';

export function getGuidedTutorialPendingKey(userName: string) {
  return getUserStorageKey(GUIDED_TUTORIAL_PENDING_KEY_PREFIX, userName);
}

export type TutorialTargetId =
  | 'home-header'
  | 'home-metrics'
  | 'home-weekly'
  | 'home-level-quick'
  | 'tab-practice'
  | 'tab-library'
  | 'tab-settings'
  | 'home-start';

type GuidedTourStep = {
  id: TutorialTargetId;
  tab: 'home' | 'practice' | 'library' | 'settings';
  title: string;
  description: string;
  nextLabel?: string;
  allowTargetPress?: boolean;
};

export const GUIDED_TOUR_STEPS: GuidedTourStep[] = [
  {
    id: 'home-header',
    tab: 'home',
    title: 'Günlük seri ve seviyen',
    description:
      'Burada art arda çalıştığın gün sayısını (serini) ve şu an çalıştığın İngilizce seviyeni her an görebilirsin.',
  },
  {
    id: 'home-metrics',
    tab: 'home',
    title: 'Kelime ilerlemen',
    description:
      'Öğrenme aşamasındaki kelimelerin ve 6 tekrarı tamamlayıp kalıcı olarak öğrendiğin kelimelerin sayısı burada takip edilir.',
  },
  {
    id: 'home-weekly',
    tab: 'home',
    title: 'Haftalık ritmin',
    description:
      'Son 7 gündeki hatırlama performansını günlük grafik üzerinden izleyebilir, düzenli çalışma alışkanlığı kazanabilirsin.',
  },
  {
    id: 'home-level-quick',
    tab: 'home',
    title: 'Hızlı erişim araçları',
    description:
      'Hikâye oluştur, Pratik, Wordle ve Kütüphane ekranlarına anasayfadan tek dokunuşla geçebilirsin.',
  },
  {
    id: 'tab-practice',
    tab: 'practice',
    title: 'Pratik sekmesi',
    description:
      'Okuma pratiği ve dört seçenekli hızlı testlerle öğrendiğin kelimeleri pekiştireceğin alan burası.',
  },
  {
    id: 'tab-library',
    tab: 'library',
    title: 'Kütüphane sekmesi',
    description:
      'Tüm seviyelerdeki kelimeleri, yapay zekâ ile oluşturduğun hikâyeleri ve örnek okuma cümlelerini burada inceleyebilirsin.',
  },
  {
    id: 'tab-settings',
    tab: 'settings',
    title: 'Ayarlar sekmesi',
    description:
      'Seviyeni, günlük kelime hedefini, açık/koyu temanı, yazı boyutunu ve günlük hatırlatma bildirimlerini buradan değiştirebilirsin. Bu rehberi de istediğin zaman buradan tekrar açabilirsin.',
  },
  {
    id: 'home-start',
    tab: 'home',
    title: 'Şimdi kartları deneyelim!',
    description:
      'Anasayfaya geri döndük. Başla butonuna dokunarak gerçek kelimelerini etkilemeden 2 örnek kart üzerinde kaydırma hareketlerini deneyelim.',
    nextLabel: 'Kartları dene',
    allowTargetPress: true,
  },
];

export const TUTORIAL_SAMPLE_WORDS: DailyWordCard[] = [
  {
    wordId: -101,
    engWordName: 'discover',
    turWordName: 'keşfetmek',
    wordSamples: [
      {
        id: -101,
        engSamples: 'You can discover new words every day with Vocardo.',
        turSamples: 'Vocardo ile her gün yeni kelimeler keşfedebilirsin.',
      },
    ],
  },
  {
    wordId: -102,
    engWordName: 'journey',
    turWordName: 'yolculuk',
    wordSamples: [
      {
        id: -102,
        engSamples: 'Every small step makes your learning journey easier.',
        turSamples: 'Her küçük adım öğrenme yolculuğunu kolaylaştırır.',
      },
    ],
  },
];
