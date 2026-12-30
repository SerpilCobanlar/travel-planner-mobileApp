/**
 * Ready-made lists for the trip's list tab (#79). Adding a template inserts
 * its items as shared items, skipping texts the list already has.
 */
import type { LanguagePreference as Language } from '@/context/PreferencesContext';

export type ChecklistKind = 'packing' | 'todo';
export type ChecklistTemplateKey = 'abroad' | 'beach' | 'camping' | 'city' | 'winter';

type TemplateItem = { kind: ChecklistKind; tr: string; en: string };

export const CHECKLIST_TEMPLATE_ORDER: ChecklistTemplateKey[] = ['abroad', 'city', 'beach', 'camping', 'winter'];

const TEMPLATES: Record<ChecklistTemplateKey, TemplateItem[]> = {
  abroad: [
    { kind: 'todo', tr: 'Pasaportun geçerlilik süresini kontrol et', en: 'Check passport expiry date' },
    { kind: 'todo', tr: 'Vize gerekiyor mu, bak', en: 'Check whether you need a visa' },
    { kind: 'todo', tr: 'Seyahat sağlık sigortası yaptır', en: 'Get travel health insurance' },
    { kind: 'todo', tr: 'Bankaya yurt dışı kullanımını bildir', en: 'Tell your bank you are travelling' },
    { kind: 'todo', tr: 'Döviz al', en: 'Get some local currency' },
    { kind: 'todo', tr: 'Yurt dışı internet paketi ya da eSIM', en: 'Roaming plan or eSIM' },
    { kind: 'packing', tr: 'Pasaport', en: 'Passport' },
    { kind: 'packing', tr: 'Priz adaptörü', en: 'Plug adapter' },
    { kind: 'packing', tr: 'Şarj aletleri ve powerbank', en: 'Chargers and power bank' },
    { kind: 'packing', tr: 'Biletlerin ve rezervasyonların çıktısı', en: 'Printed tickets and bookings' },
    { kind: 'packing', tr: 'İlaçlar', en: 'Medicines' },
    { kind: 'packing', tr: 'Rahat ayakkabı', en: 'Comfortable shoes' },
  ],
  city: [
    { kind: 'todo', tr: 'Müze kartı ya da şehir kartı al', en: 'Buy a museum or city pass' },
    { kind: 'todo', tr: 'Toplu taşıma kartı', en: 'Public transport card' },
    { kind: 'todo', tr: 'Restoran rezervasyonları', en: 'Restaurant bookings' },
    { kind: 'packing', tr: 'Rahat yürüyüş ayakkabısı', en: 'Comfortable walking shoes' },
    { kind: 'packing', tr: 'Küçük sırt çantası', en: 'Small backpack' },
    { kind: 'packing', tr: 'Powerbank', en: 'Power bank' },
    { kind: 'packing', tr: 'Su matarası', en: 'Water bottle' },
    { kind: 'packing', tr: 'Şemsiye', en: 'Umbrella' },
    { kind: 'packing', tr: 'Güneş gözlüğü', en: 'Sunglasses' },
  ],
  camping: [
    { kind: 'todo', tr: 'Kamp yeri rezervasyonu', en: 'Book the campsite' },
    { kind: 'todo', tr: 'Hava durumuna bak', en: 'Check the weather' },
    { kind: 'packing', tr: 'Çadır', en: 'Tent' },
    { kind: 'packing', tr: 'Uyku tulumu', en: 'Sleeping bag' },
    { kind: 'packing', tr: 'Mat', en: 'Sleeping mat' },
    { kind: 'packing', tr: 'Kafa lambası', en: 'Head torch' },
    { kind: 'packing', tr: 'Kamp ocağı ve kartuş', en: 'Camping stove and gas' },
    { kind: 'packing', tr: 'Çakı', en: 'Pocket knife' },
    { kind: 'packing', tr: 'İlk yardım çantası', en: 'First aid kit' },
    { kind: 'packing', tr: 'Sinek kovucu', en: 'Insect repellent' },
    { kind: 'packing', tr: 'Çöp poşetleri', en: 'Rubbish bags' },
  ],
  // Summer by the sea (#136).
  beach: [
    { kind: 'todo', tr: 'Plaj ya da şezlong yerini ayırt', en: 'Book beach loungers' },
    { kind: 'todo', tr: 'Tekne turu saatlerine bak', en: 'Check boat tour times' },
    { kind: 'packing', tr: 'Mayo', en: 'Swimsuit' },
    { kind: 'packing', tr: 'Güneş kremi', en: 'Sunscreen' },
    { kind: 'packing', tr: 'Güneş gözlüğü', en: 'Sunglasses' },
    { kind: 'packing', tr: 'Şapka', en: 'Sun hat' },
    { kind: 'packing', tr: 'Plaj havlusu', en: 'Beach towel' },
    { kind: 'packing', tr: 'Terlik', en: 'Flip-flops' },
    { kind: 'packing', tr: 'Su geçirmez telefon kılıfı', en: 'Waterproof phone case' },
  ],
  winter: [
    { kind: 'todo', tr: 'Kayak pası ya da ekipman kirala', en: 'Ski pass or equipment rental' },
    { kind: 'todo', tr: 'Zincir ya da kış lastiği', en: 'Snow chains or winter tyres' },
    { kind: 'packing', tr: 'Mont', en: 'Winter coat' },
    { kind: 'packing', tr: 'Termal içlik', en: 'Thermal underwear' },
    { kind: 'packing', tr: 'Bere, atkı, eldiven', en: 'Hat, scarf and gloves' },
    { kind: 'packing', tr: 'Su geçirmez bot', en: 'Waterproof boots' },
    { kind: 'packing', tr: 'Yün çorap', en: 'Wool socks' },
    { kind: 'packing', tr: 'Dudak kremi', en: 'Lip balm' },
    { kind: 'packing', tr: 'Güneş kremi', en: 'Sunscreen' },
  ],
};

export function templateItems(key: ChecklistTemplateKey, language: Language): { kind: ChecklistKind; text: string }[] {
  return TEMPLATES[key].map((item) => ({ kind: item.kind, text: language === 'tr' ? item.tr : item.en }));
}
