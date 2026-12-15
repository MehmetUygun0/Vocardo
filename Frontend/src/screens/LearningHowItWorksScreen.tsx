import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '@/src/components/BackButton';
import { getAppTheme } from '@/src/theme';
import { AppFontScale, FONT_SCALE_MULTIPLIERS } from '@/src/types/preferences';

type LearningHowItWorksScreenProps = {
  isDarkMode?: boolean;
  fontScale?: AppFontScale;
  onBack: () => void;
};

const retentionSteps = [
  { step: '1', interval: '1 gün', height: 26, label: 'İlk iz', isFinal: false },
  { step: '2', interval: '5 gün', height: 42, label: 'Tanıma', isFinal: false },
  { step: '3', interval: '1 hf', height: 58, label: 'Pekişme', isFinal: false },
  { step: '4', interval: '3 hf', height: 74, label: 'Direnç', isFinal: false },
  { step: '5', interval: '1 ay', height: 92, label: 'Kalıcılık', isFinal: false },
  { step: '6', interval: '2 ay', height: 112, label: 'Öğrenildi', isFinal: true },
] as const;

const cardFlowItems: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  softLight: string;
  softDark: string;
  title: string;
  body: string;
}[] = [
  {
    icon: 'arrow-forward-circle-outline',
    color: '#16a34a',
    softLight: '#dcfce7',
    softDark: '#14532d',
    title: 'Sağa kaydır · Biliyorum',
    body: 'İlk kez gördüğün bir kelimeyi zaten biliyorsan doğrudan öğrenildi sayılır. Tekrar aşamasındaki bir kelime ise bir üst hafıza adımına taşınır.',
  },
  {
    icon: 'arrow-back-circle-outline',
    color: '#ea580c',
    softLight: '#ffedd5',
    softDark: '#431407',
    title: 'Sola kaydır · Bilmiyorum',
    body: 'Kart döner; anlamı, telaffuzu ve örnek cümleyi görürsün. Kelime başlangıç adımına döner ve hafızan tazelenene kadar yeniden karşına çıkar.',
  },
  {
    icon: 'calendar-outline',
    color: '#2563eb',
    softLight: '#dbeafe',
    softDark: '#172554',
    title: 'Zamanı gelince tekrar',
    body: 'Hangi kelimeyi ne zaman görmen gerektiğini uygulama hesaplar. Böylece yeni kelimelerle tekrar bekleyen kelimeler birbirine karışmaz.',
  },
];

const supportTools: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  title: string;
  description: string;
}[] = [
  {
    icon: 'chatbubble-ellipses-outline',
    color: '#7c3aed',
    title: 'Pratik',
    description: 'Dört seçenekli hızlı sorularla aktif hatırlama kasını çalıştırır ve haftalık ritmine katkı sağlar.',
  },
  {
    icon: 'book-outline',
    color: '#2563eb',
    title: 'Hikâye Oluştur',
    description: 'Çalıştığın kelimelerden seviyene uygun kısa İngilizce hikâyeler üretir; bağlam içinde okuyup dinleyerek hafızayı güçlendirir.',
  },
  {
    icon: 'grid-outline',
    color: '#d97706',
    title: 'Wordle',
    description: 'Takip ettiğin kelimeleri harf harf tahmin ederek oyunla pekiştirmeni ve hafızanı canlı tutmanı sağlar.',
  },
];

export function LearningHowItWorksScreen({
  isDarkMode = false,
  fontScale = 'normal',
  onBack,
}: Readonly<LearningHowItWorksScreenProps>) {
  const insets = useSafeAreaInsets();
  const theme = getAppTheme(isDarkMode);
  const fontMultiplier = FONT_SCALE_MULTIPLIERS[fontScale];

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 8,
            backgroundColor: theme.background,
            borderBottomColor: theme.divider,
          },
        ]}>
        <View style={styles.headerSide}>
          <BackButton onPress={onBack} isDarkMode={isDarkMode} />
        </View>
        <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
          Nasıl işliyor?
        </Text>
        <View style={styles.headerSide} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + 36, 48) },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.heroBlock}>
          <View style={styles.eyebrowRow}>
            <Ionicons name="sparkles" size={15} color={theme.accent} />
            <Text style={[styles.eyebrow, { color: theme.accent }]}>
              ARALIKLI TEKRAR · KALICI HAFIZA
            </Text>
          </View>
          <Text
            style={[
              styles.heroTitle,
              {
                color: theme.text,
                fontSize: 30 * fontMultiplier,
                lineHeight: 37 * fontMultiplier,
              },
            ]}>
            Kelimeleri ezberleme, kalıcı hafızana yerleştir.
          </Text>
          <Text
            style={[
              styles.leadText,
              {
                color: theme.muted,
                fontSize: 15 * fontMultiplier,
                lineHeight: 24 * fontMultiplier,
              },
            ]}>
            İnsan beyni yeni öğrendiği bir kelimeyi kısa sürede unutmaya başlar. Vocardo, kelimeyi
            tam unutmaya yaklaştığın anlarda yeniden karşına çıkararak kısa süreli ezberi uzun
            süreli hafızaya dönüştürür.
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: theme.divider }]} />

        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeadingRow}>
            <View style={[styles.sectionIconCircle, { backgroundColor: theme.accentSoft }]}>
              <Ionicons name="trending-up-outline" size={20} color={theme.accent} />
            </View>
            <View style={styles.sectionHeadingCopy}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.text, fontSize: 21 * fontMultiplier },
                ]}>
                6 adımda hafıza güçlenir
              </Text>
              <Text style={[styles.sectionCaption, { color: theme.muted }]}>
                Her doğru hatırlamada bekleme süresi uzar
              </Text>
            </View>
          </View>

          <View style={styles.chartArea}>
            {retentionSteps.map((item) => {
              const barColor = item.isFinal ? theme.success : theme.accent;
              const defaultBarBg = isDarkMode
                ? 'rgba(96, 165, 250, 0.14)'
                : 'rgba(37, 99, 235, 0.08)';
              const barBg = item.isFinal ? theme.successSoft : defaultBarBg;

              return (
                <View key={item.step} style={styles.chartCol}>
                  <View style={styles.chartTopSlot}>
                    {item.isFinal ? (
                      <Ionicons name="checkmark-circle" size={18} color={theme.success} />
                    ) : (
                      <Text style={[styles.chartStepNumber, { color: theme.muted }]}>
                        {item.step}.
                      </Text>
                    )}
                  </View>
                  <View style={[styles.chartBarTrack, { backgroundColor: barBg }]}>
                    <View
                      style={[
                        styles.chartBarFill,
                        {
                          height: item.height,
                          backgroundColor: barColor,
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.chartInterval,
                      { color: item.isFinal ? theme.success : theme.text },
                    ]}>
                    {item.interval}
                  </Text>
                  <Text style={[styles.chartSubLabel, { color: theme.muted }]} numberOfLines={1}>
                    {item.label}
                  </Text>
                </View>
              );
            })}
          </View>

          <Text
            style={[
              styles.bodyText,
              {
                color: theme.textSoft,
                fontSize: 15 * fontMultiplier,
                lineHeight: 24 * fontMultiplier,
              },
            ]}>
            Bir kelimeyi öğrendiğin sayılabilmesi için{' '}
            <Text style={[styles.emphasisText, { color: theme.text }]}>6 farklı zamanda</Text>{' '}
            üst üste doğru hatırlaman gerekir. 1 günden başlayıp 2 aya kadar uzayan bu aralıkları
            başarıyla geçtiğinde kelime artık kalıcı hafızana yerleşmiş kabul edilir.
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: theme.divider }]} />

        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeadingRow}>
            <View style={[styles.sectionIconCircle, { backgroundColor: theme.warningSoft }]}>
              <Ionicons name="refresh-outline" size={20} color="#ea580c" />
            </View>
            <View style={styles.sectionHeadingCopy}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.text, fontSize: 21 * fontMultiplier },
                ]}>
                Neden tek yanlışta başa döner?
              </Text>
              <Text style={[styles.sectionCaption, { color: theme.muted }]}>
                Tahmin değil, gerçek hatırlama ölçülür
              </Text>
            </View>
          </View>

          <View style={styles.cycleGraphic}>
            <View style={styles.cycleNode}>
              <Ionicons name="bulb-outline" size={18} color={theme.accent} />
              <Text style={[styles.cycleNodeLabel, { color: theme.text }]}>Gör & Hatırla</Text>
            </View>
            <Ionicons name="arrow-forward" size={16} color={theme.subtle} />
            <View style={styles.cycleNode}>
              <Ionicons name="checkmark-done-outline" size={18} color={theme.success} />
              <Text style={[styles.cycleNodeLabel, { color: theme.text }]}>Doğruysa İlerle</Text>
            </View>
            <Ionicons name="arrow-forward" size={16} color={theme.subtle} />
            <View style={styles.cycleNode}>
              <Ionicons name="return-up-back-outline" size={18} color="#ea580c" />
              <Text style={[styles.cycleNodeLabel, { color: theme.text }]}>Yanlışsa Yenile</Text>
            </View>
          </View>

          <Text
            style={[
              styles.bodyText,
              {
                color: theme.textSoft,
                fontSize: 15 * fontMultiplier,
                lineHeight: 24 * fontMultiplier,
              },
            ]}>
            Örneğin 5. adıma gelmiş bir kelimeyi hatırlayamadığında süreç sıfırlanır. Çünkü sistem,
            kelimenin henüz kalıcı hafızaya tam oturmadığını anlar ve seni sağlam bir temelle tekrar
            çalıştırır.
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: theme.divider }]} />

        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeadingRow}>
            <View style={[styles.sectionIconCircle, { backgroundColor: theme.successSoft }]}>
              <Ionicons name="layers-outline" size={20} color={theme.success} />
            </View>
            <View style={styles.sectionHeadingCopy}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.text, fontSize: 21 * fontMultiplier },
                ]}>
                Günlük kartlar nasıl kullanılır?
              </Text>
              <Text style={[styles.sectionCaption, { color: theme.muted }]}>
                Hızlı kaydırma hareketleriyle günlük akış
              </Text>
            </View>
          </View>

          <View style={styles.timelineList}>
            {cardFlowItems.map((item, index) => {
              const isLast = index === cardFlowItems.length - 1;

              return (
                <View key={item.title} style={styles.timelineRow}>
                  <View style={styles.timelineRail}>
                    <View
                      style={[
                        styles.timelineDot,
                        { backgroundColor: isDarkMode ? item.softDark : item.softLight },
                      ]}>
                      <Ionicons name={item.icon} size={22} color={item.color} />
                    </View>
                    {!isLast ? (
                      <View style={[styles.timelineLine, { backgroundColor: theme.divider }]} />
                    ) : null}
                  </View>
                  <View style={[styles.timelineCopy, !isLast ? styles.timelineCopySpaced : null]}>
                    <Text
                      style={[
                        styles.timelineTitle,
                        { color: theme.text, fontSize: 16 * fontMultiplier },
                      ]}>
                      {item.title}
                    </Text>
                    <Text
                      style={[
                        styles.bodyText,
                        {
                          color: theme.muted,
                          fontSize: 14 * fontMultiplier,
                          lineHeight: 22 * fontMultiplier,
                        },
                      ]}>
                      {item.body}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: theme.divider }]} />

        <View style={styles.sectionBlock}>
          <Text
            style={[
              styles.sectionTitle,
              { color: theme.text, fontSize: 21 * fontMultiplier },
            ]}>
            Hafızayı destekleyen diğer araçlar
          </Text>
          <View style={styles.toolList}>
            {supportTools.map((tool) => (
              <View key={tool.title} style={styles.toolRow}>
                <Ionicons name={tool.icon} size={22} color={tool.color} style={styles.toolIcon} />
                <View style={styles.toolCopy}>
                  <Text
                    style={[
                      styles.toolTitle,
                      { color: theme.text, fontSize: 16 * fontMultiplier },
                    ]}>
                    {tool.title}
                  </Text>
                  <Text
                    style={[
                      styles.bodyText,
                      {
                        color: theme.muted,
                        fontSize: 14 * fontMultiplier,
                        lineHeight: 22 * fontMultiplier,
                      },
                    ]}>
                    {tool.description}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSide: {
    minWidth: 76,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 22,
    gap: 24,
  },
  heroBlock: {
    gap: 10,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  heroTitle: {
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  leadText: {
    marginTop: 2,
  },
  divider: {
    height: 1,
    width: '100%',
  },
  sectionBlock: {
    gap: 16,
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sectionIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeadingCopy: {
    flex: 1,
    gap: 2,
  },
  sectionTitle: {
    fontWeight: '900',
  },
  sectionCaption: {
    fontSize: 13,
    fontWeight: '600',
  },
  chartArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 8,
    paddingBottom: 4,
  },
  chartCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  chartTopSlot: {
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chartStepNumber: {
    fontSize: 12,
    fontWeight: '800',
  },
  chartBarTrack: {
    width: '100%',
    maxWidth: 34,
    height: 112,
    borderRadius: 12,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  chartBarFill: {
    width: '100%',
    borderRadius: 12,
  },
  chartInterval: {
    fontSize: 12,
    fontWeight: '900',
  },
  chartSubLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  cycleGraphic: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    paddingVertical: 6,
  },
  cycleNode: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  cycleNodeLabel: {
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  bodyText: {
    fontWeight: '400',
  },
  emphasisText: {
    fontWeight: '800',
  },
  timelineList: {
    marginTop: 2,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 14,
  },
  timelineRail: {
    width: 40,
    alignItems: 'center',
  },
  timelineDot: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineLine: {
    width: 2,
    flex: 1,
    marginVertical: 4,
    borderRadius: 1,
  },
  timelineCopy: {
    flex: 1,
    gap: 4,
    paddingTop: 2,
  },
  timelineCopySpaced: {
    paddingBottom: 20,
  },
  timelineTitle: {
    fontWeight: '800',
  },
  toolList: {
    gap: 16,
  },
  toolRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  toolIcon: {
    marginTop: 2,
  },
  toolCopy: {
    flex: 1,
    gap: 3,
  },
  toolTitle: {
    fontWeight: '800',
  },
});
