import type { Locale } from './index';
import { getLocale } from './index';

/**
 * Customer stories, one per house, plus the shared reaction lines. Kept apart from the UI
 * dictionaries because they are long, list-shaped copy. Same voice as the UI: warm, local,
 * gently funny, never at the player's expense.
 */

export interface HouseCopy {
  /** Short name of the job site. */
  readonly title: string;
  readonly customer: string;
  /** Shown once, when the first room of the house opens. */
  readonly story: string;
  /** Things the customer says while you work (one per room, cycled). */
  readonly lines: readonly string[];
  /** Said when the last room of the house is done. */
  readonly thanks: string;
}

export interface StoryCopy {
  readonly houses: readonly HouseCopy[];
  /** Reactions on the results card, by star count. */
  readonly reactions: Readonly<Record<1 | 2 | 3, readonly string[]>>;
}

const tr: StoryCopy = {
  houses: [
    {
      title: "Moda'daki apartman",
      customer: 'Ayşe Teyze',
      story: 'Torunlar bayramda gelecek. Banyo pırıl pırıl olmazsa ayıp olur, evladım!',
      lines: ['Fayanslar pırıl pırıl olsun!', 'Aman evladım, dikkat!'],
      thanks: 'Maşallah! Al şu lokumu da, eli boş gitme.',
    },
    {
      title: "Kadıköy'de dubleks",
      customer: 'Mehmet Bey',
      story: 'Hanım çamaşır odası istiyor, ben huzur istiyorum. İkisini de sen halledeceksin usta.',
      lines: ['Çay hazır usta.', 'Ölçü önemli usta.'],
      thanks: 'Hanım da beğendi. Bu bir mucize!',
    },
    {
      title: "Cihangir'de çatı katı",
      customer: 'Zeynep',
      story: 'Yeni evime taşındım! Terasta kahve içmek istiyorum ama zemin buna izin vermiyor.',
      lines: ['Teras harika olacak!', 'Fotoğrafını çekeceğim!'],
      thanks: 'Paylaştım, herkes ustamın numarasını istiyor!',
    },
    {
      title: "Karaköy'de kafe",
      customer: 'Barista Can',
      story: 'Kafe cuma açılıyor. Kahve hazır, fincan hazır, zemin... o sende usta.',
      lines: ['Zemin kahve kadar güzel olsun.', 'Cuma açılıyoruz usta!'],
      thanks: 'Bu zeminde kahveler bile daha lezzetli!',
    },
    {
      title: "Bursa'da aile evi",
      customer: 'Hatice Hanım',
      story: 'Kalabalık aileyiz usta. Salonda sütunlar var, aman çocuklar çarpmasın.',
      lines: ['Sütunlara dikkat usta.', 'Sofra hazır, buyur.'],
      thanks: 'Ellerine sağlık! Sofra hazır, buyur otur.',
    },
    {
      title: 'Çarşıda dükkân',
      customer: 'Rıza Usta',
      story: 'Kırk yıldır bu dükkândayım, zemin de kırk yaşında. İkimiz de yenilenmeyi hak ettik.',
      lines: ['Kırık fayansı atma usta.', 'Çayın benden.'],
      thanks: 'Kırk yılda böyle zemin görmedim!',
    },
    {
      title: "Bodrum'da villa",
      customer: 'Selin',
      story:
        'Cumartesi havuz başında parti var! Havuzun kenarı kıvrım kıvrım, sen eğri kesmeyi bilirsin değil mi?',
      lines: ['Havuz yuvarlak, dikkat!', 'Zemin kaygan, yavaş!'],
      thanks: 'Bu parti senin şerefine usta!',
    },
    {
      title: "Ayvalık'ta taş ev",
      customer: 'Kemal Kaptan',
      story: 'Denizde kırk yıl, karada bir banyo. Cam fayans istiyorum, deniz gibi parlasın.',
      lines: ['Tek kesim, iyi nişan al.', 'Kesim dümdüz olsun.'],
      thanks: 'Yelkenler fora! Banyo gemi gibi tertemiz.',
    },
    {
      title: 'Mahalle hamamı',
      customer: 'Nurettin Ağa',
      story: 'Hamamın göbek taşı yorgun, kurnalar küskün. Bir usta eli değsin istiyorum.',
      lines: ['Hamam işi sabır işi.', 'Acele yok usta.'],
      thanks: 'Kese de köpük de benden, hamam bugün senin!',
    },
    {
      title: "Balat'ta kedili kafe",
      customer: 'Elif',
      story: 'Kafenin asıl patronu kedimiz Pamuk. Nereye oturursa orası onun. Sen etrafından dolaş usta.',
      lines: ["Pamuk'a dikkat!", 'Pamuk seni sevdi.'],
      thanks: 'Pamuk bile mırladı. Bu bir onay!',
    },
    {
      title: 'Muayenehane katı',
      customer: 'Doktor Orhan',
      story: 'Borular her yerde, tesisatçı kaçtı. Delikli fayans lazım, tek seferde ve tertemiz.',
      lines: ['Milim milim ölç.', 'Ameliyat gibi titiz ol.'],
      thanks: 'Teşhis: kusursuz zemin. Tedavi: gerek yok.',
    },
    {
      title: 'Mahalle camisinin avlusu',
      customer: 'Muhtar Fikret Bey',
      story: 'Bayramdan önce cami avlusunun taşları yenilenmeli. Cemaat bekliyor, mahalle sana güveniyor.',
      lines: ['Şadırvana özen göster.', 'Sağlam olsun usta.'],
      thanks: 'Mahalle adına teşekkürler usta, eline sağlık.',
    },
    {
      title: 'Kaplıca oteli',
      customer: 'Defne Hanım',
      story: 'Kaplıca suyu şifalı ama zemin hasta. Hamam da havuz da senden şifa bekliyor.',
      lines: ['Kenarlar düzgün olsun.', 'Çayın sıcak usta.'],
      thanks: 'Misafirler seni soruyor, kartını bırak!',
    },
    {
      title: 'Köşedeki pastane',
      customer: 'Gül Abla',
      story: 'Vitrinim tatlı, zeminim acı. Şeker gibi bir zemin yap, baklava benden.',
      lines: ['Pürüzsüz olsun usta.', 'Tempo düşmesin!'],
      thanks: 'Baklavan paketlendi, afiyet olsun usta!',
    },
    {
      title: 'Eski konak avlusu',
      customer: 'Saffet Bey',
      story: 'Bu konak üç kuşaktır bizde. Avlu taşları dedemin dedesinden kalma. Onları mahcup etme usta.',
      lines: ['Yavaş kes usta.', 'Güllere dikkat!'],
      thanks: 'Dedelerim görse gurur duyardı.',
    },
    {
      title: 'Yeni evlilerin evi',
      customer: 'Ece',
      story: "Deniz'le yeni evlendik. Bütçe az, hayal çok. Fireyi az tut usta, düğün borcu var.",
      lines: ['Desen sende usta.', 'Artanları sakla.'],
      thanks: 'Bu evde kavga etmek imkânsız, çok güzel oldu!',
    },
    {
      title: 'Butik otel',
      customer: 'Bora Bey',
      story: 'Otelin yıldızı sensin usta. Havuz, teras, bahçe; misafirler sezon başında geliyor.',
      lines: ['Açılar düzgün olsun.', 'Güneş batmadan bitsin!'],
      thanks: 'Sayende otele bir yıldız daha ekledik!',
    },
    {
      title: 'Tarihi hamam restorasyonu',
      customer: 'Mimar Leyla',
      story: 'Beş yüz yıllık hamamı ayağa kaldırıyoruz. Her taş belgeli, her kesim önemli.',
      lines: ['Ustalık sende.', 'Göbek taşı tam otursun.'],
      thanks: 'Müze müdürlüğü bile tebrik etti!',
    },
    {
      title: 'Lokanta ve üst kat',
      customer: 'Aşçı Ali Usta',
      story: 'Aşağıda lokanta, yukarıda ev. Ocağın başından kalkamıyorum, zeminler sende.',
      lines: ['Tıkır tıkır çalış usta.', 'Mutfak sağlam olsun.'],
      thanks: 'Bugün yemek benden, en güzel tabak senin!',
    },
    {
      title: 'Kervansaray açılışı',
      customer: 'Rehber Melis',
      story: 'Eski kervansaray yeniden açılıyor! Avlu, hamam, havuz, kafe... Büyük finalin ustası sensin.',
      lines: ['Açılış çok yakın!', 'Heyecandan uyuyamadım!'],
      thanks: 'Tarih seni yazacak usta!',
    },
    {
      title: "Alanya'da emekli villası",
      customer: 'Greta Hanım',
      story:
        "Hamburg'da otuz yıl matematik öğrettim, şimdi Alanya'da güneşi seçtim. Havuz kenarındaki çatlakları saydım: tam on yedi!",
      lines: ['Kırk beş derece, dikkat!', 'Sabırsızlanıyorum!'],
      thanks: 'Notum: yüz üzerinden yüz! Bir de elmalı kek, eli boş gitme.',
    },
    {
      title: "İznik'te çini atölyesi",
      customer: 'Kenji Bey',
      story:
        "Kyoto'dan İznik çinisini öğrenmeye geldim. Atölyemin zemini de hocamın çinileri kadar düzgün olmalı.",
      lines: ['Üç kez ölç usta.', 'Çay mı, matcha mı?'],
      thanks: "Hocam bile 'usta işi' dedi. Teşekkürler, arigato!",
    },
    {
      title: "Nişantaşı'nda butik",
      customer: 'Amara',
      story:
        "Lagos'tan İstanbul'a kumaşlarımla geldim! Butiğim cuma açılıyor, zemin de koleksiyon kadar şık olmalı.",
      lines: ['Renkler harika uydu!', 'Her parça tam otursun.'],
      thanks: 'Açılışta herkes önce zemini sordu. Yeni koleksiyonun adı: Usta!',
    },
    {
      title: "Kaş'ta ressam evi",
      customer: 'Lucia',
      story:
        "Meksika'da, Puebla'da büyüdüm; orada evler rengarenk çinilerle süslüdür. Kaş'taki evim de öyle olsun istiyorum!",
      lines: ['Palet benden, kesim senden.', 'Sıra zeminde usta.'],
      thanks: 'Bu zemini tabloya çevireceğim, köşesine de senin adını yazacağım!',
    },
    {
      title: "Bozcaada'da uzaktan çalışma evi",
      customer: 'Arjun',
      story:
        "Bengaluru'dan geldim. Şirketim çok uzakta ama internet burada. Ev ofisimin ve banyomun biraz hata ayıklamaya ihtiyacı var.",
      lines: ['Herkes seni izliyor!', 'Ben toplantıdayım, sen işte.'],
      thanks: 'Bütün ekip zemine bayıldı. Keşke kodum da senin kesimlerin kadar temiz olsa!',
    },
    {
      title: 'Tarihi hamam restorasyonu',
      customer: 'Hüseyin Usta',
      story:
        'Kırk yıldır bu hamamın kurnalarına bakarım. Kubbenin altı sana emanet, tek bir çatlak kalmasın.',
      lines: ['Taşı tanı, sonra kes.', 'Acele işe şeytan karışır.'],
      thanks: 'Ustam bile böyle döşeyemezdi. Elinin emeğine sağlık!',
    },
    {
      title: "Bodrum'da taş konak",
      customer: 'Sofia',
      story: "Atinalıyım, Bodrum'a aşık oldum. Avlu, havuz, kolonlar... Her kesim tam olmalı, fazlası yok.",
      lines: ['Tek kesim, tek şans.', 'Kolonlara dikkat!'],
      thanks: 'Avlum bir müze gibi oldu. Efharisto, usta!',
    },
    {
      title: 'Ustalar ustasının sınavı',
      customer: 'Nazlı Hoca',
      story: 'Fayans okulunun hocasıyım. Bu ev son sınavın: her oda zor, her kesim sayılı.',
      lines: ['Göz ölçüsü yetmez.', 'Sınav başladı!'],
      thanks: 'Tebrikler, artık sen de ustalar ustasısın!',
    },
    {
      title: "Karaköy'de lokanta mutfağı",
      customer: 'Şef Murat',
      story:
        'Yirmi yıllık lokantamın mutfağı yenileniyor. Tezgah altı, boru, kolon... her köşe dar, her kesim hesaplı olmalı.',
      lines: ['Servis saati yaklaşıyor!', 'Bıçak gibi kes usta.'],
      thanks: 'Mutfak öyle temiz ki yemekler daha lezzetli oldu! Akşam yemeği benden.',
    },
    {
      title: "Seul'den gelen kafe",
      customer: 'Min-ji',
      story: "Seul'de kafem vardı, şimdi İstanbul'da açıyorum. Zemin hem modern hem sıcak olmalı.",
      lines: ['Bir latte ister misin?', 'Simetri çok önemli!'],
      thanks: 'Müşteriler önce zemini fotoğraflıyor. Kamsahamnida, usta!',
    },
    {
      title: "Çeşme'de butik otel",
      customer: 'Elif Hanım',
      story:
        'Otelin havuz başı ve terasları sezona yetişmeli. Misafirler yalınayak yürüyecek, tek bir kenar sivri kalmasın.',
      lines: ['Sezon kapıda!', 'Havuzun kenarına dikkat.'],
      thanks: 'Bu yaz bütün odalar dolu, herkes zemini konuşuyor!',
    },
    {
      title: "Bursa'da asırlık kaplıca",
      customer: 'Rasim Ağa',
      story: 'Dedemden kalma kaplıcanın kurnaları, boruları, kubbeleri... Her parça taşın ruhuna uymalı.',
      lines: ['Buhar gözünü yanıltmasın.', 'Sabır ustalığın yarısıdır.'],
      thanks: 'Dedem görse gururlanırdı. Çayın ve lokumun benden, usta!',
    },
    {
      title: 'Marakeş esintili mağaza',
      customer: 'Youssef',
      story:
        "Fas'tan getirdiğim halılar ve lambalar için bir mağaza açıyorum. Zemin onlar kadar göz alıcı olmalı.",
      lines: ['Renkler dans etsin!', 'Her köşe bir sanat eseri.'],
      thanks: 'Mağazam Marakeş çarşısı gibi oldu. Şükran, usta!',
    },
    {
      title: "Mardin'de taş avlu",
      customer: 'Leyla',
      story: "Mardin'deki taş evimizin avlusunda çeşme, kolonlar ve kemerler var. Zemin taşla bir olmalı.",
      lines: ['Taşın rengi her şeydir.', 'Akşam güneşi vurunca bak!'],
      thanks: 'Avlumuz eskisinden de güzel oldu. Mırra tatlısı senden kaçmaz!',
    },
    {
      title: 'Büyük ustalık sınavı',
      customer: 'Usta Başı Kemal',
      story:
        'Bütün loncanın önünde son sınav: her oda farklı, her kesim sayılı. Geçersen adın ustalar duvarına yazılır.',
      lines: ['Bütün lonca seni izliyor.', 'Son kesim en zorudur.'],
      thanks: 'Adın artık ustalar duvarında. Sen gerçek bir büyük ustasın!',
    },
  ],
  reactions: {
    3: [
      'Kusursuz! Sen ustaların ustasısın.',
      'Bu zeminden yemek yenir, o kadar temiz.',
      'Gözlerime inanamıyorum, harika!',
    ],
    2: ['Çok güzel oldu, ellerine sağlık.', 'Derzler de yakışmış, beğendim.', 'İşini biliyorsun usta.'],
    1: [
      'Olmuş usta, bir dahakine daha da iyi olur.',
      'Fena değil! Bir çay iç, kafan dinlensin.',
      'Biraz fire var ama zemin sapasağlam.',
    ],
  },
};

const en: StoryCopy = {
  houses: [
    {
      title: 'Flat in Moda',
      customer: 'Auntie Ayşe',
      story: 'The grandkids are coming for the holiday. A shabby bathroom? Not on my watch, dear!',
      lines: ['Make the tiles shine!', 'Careful, dear!'],
      thanks: 'Wonderful! Take some Turkish delight, never leave empty-handed.',
    },
    {
      title: 'Duplex in Kadıköy',
      customer: 'Mr. Mehmet',
      story: 'My wife wants a laundry room, I want some peace. You are handling both, master.',
      lines: ['Tea is ready, master.', 'Measure well, master.'],
      thanks: 'Even my wife likes it. That is a miracle!',
    },
    {
      title: 'Attic flat in Cihangir',
      customer: 'Zeynep',
      story: 'I just moved in! I want coffee on the terrace, but the floor will not let me.',
      lines: ['The terrace will look great!', 'I will post a photo!'],
      thanks: 'Posted it, and now everyone wants your number!',
    },
    {
      title: 'Cafe in Karaköy',
      customer: 'Barista Can',
      story: 'The cafe opens on Friday. Coffee ready, cups ready, floor... that one is on you.',
      lines: ['Make the floor as good as the coffee.', 'We open on Friday!'],
      thanks: 'With this floor even the coffee tastes better!',
    },
    {
      title: 'Family home in Bursa',
      customer: 'Mrs. Hatice',
      story: 'We are a big family, master. The living room has columns, so mind the kids.',
      lines: ['Mind the columns, master.', 'Dinner is ready, join us.'],
      thanks: 'Bless your hands! Dinner is ready, have a seat.',
    },
    {
      title: 'Shop in the bazaar',
      customer: 'Master Rıza',
      story: 'Forty years in this shop, and the floor is forty too. We both deserve a refresh.',
      lines: ['Keep that chipped tile.', 'Tea is on me.'],
      thanks: 'Forty years and never a floor like this!',
    },
    {
      title: 'Villa in Bodrum',
      customer: 'Selin',
      story: 'Pool party on Saturday! The pool edge is all curves. You can cut curves, right?',
      lines: ['Round pool, be careful!', 'Slippery floor, go slow!'],
      thanks: 'This party is in your honor, master!',
    },
    {
      title: 'Stone house in Ayvalık',
      customer: 'Captain Kemal',
      story: 'Forty years at sea, one bathroom on land. I want glass tiles that shine like the sea.',
      lines: ['One cut, aim well.', 'Keep the cut straight.'],
      thanks: 'Hoist the sails! This bathroom is shipshape.',
    },
    {
      title: 'Neighborhood hamam',
      customer: 'Nurettin Ağa',
      story: "The center stone is tired and the basins are sulking. The hamam needs a master's touch.",
      lines: ['Hamam work takes patience.', 'No hurry, master.'],
      thanks: 'Scrub and foam on the house, the hamam is yours today!',
    },
    {
      title: 'Cat cafe in Balat',
      customer: 'Elif',
      story: 'The real boss here is our cat, Pamuk. Wherever she sits is hers. Just work around her.',
      lines: ['Watch out for Pamuk!', 'Pamuk likes you.'],
      thanks: 'Even Pamuk purred. That is approval!',
    },
    {
      title: 'Clinic floor',
      customer: 'Doctor Orhan',
      story: 'Pipes everywhere and the plumber ran off. I need tiles with holes, clean and in one go.',
      lines: ['Measure to the millimeter.', 'Precise, like surgery.'],
      thanks: 'Diagnosis: flawless floor. Treatment: none needed.',
    },
    {
      title: 'Mosque courtyard',
      customer: 'Headman Fikret',
      story:
        'The mosque courtyard needs new stones before the holiday. The whole neighborhood is counting on you.',
      lines: ['Take care by the fountain.', 'Make it sturdy, master.'],
      thanks: 'Thank you from the whole neighborhood, master.',
    },
    {
      title: 'Thermal spa hotel',
      customer: 'Mrs. Defne',
      story: 'The spring water heals, but the floor is ailing. The hamam and the pool await your cure.',
      lines: ['Keep the edges neat.', 'Your tea is hot.'],
      thanks: 'Guests keep asking about you. Leave your card!',
    },
    {
      title: 'Corner patisserie',
      customer: 'Sister Gül',
      story: 'My display is sweet, my floor is sour. Make it sweet as sugar and the baklava is on me.',
      lines: ['Smooth as frosting, please.', 'Keep the pace up!'],
      thanks: 'Your baklava is boxed. Enjoy, master!',
    },
    {
      title: 'Old mansion courtyard',
      customer: 'Mr. Saffet',
      story:
        'Three generations in this mansion. The courtyard stones outlived my great-grandfather. Do them proud.',
      lines: ['Cut slowly, master.', 'Mind the roses!'],
      thanks: 'My ancestors would be proud.',
    },
    {
      title: "Newlyweds' home",
      customer: 'Ece',
      story:
        'Deniz and I just got married. Small budget, big dreams. Keep the waste low, the wedding is not paid off yet.',
      lines: ['You pick the pattern.', 'Save the offcuts.'],
      thanks: 'Nobody could argue in a home this pretty!',
    },
    {
      title: 'Boutique hotel',
      customer: 'Mr. Bora',
      story:
        'You are the star of this hotel, master. Pool, terrace, garden; guests arrive at the start of the season.',
      lines: ['Keep the angles clean.', 'Finish before sunset!'],
      thanks: 'Thanks to you, the hotel just earned another star!',
    },
    {
      title: 'Historic hamam restoration',
      customer: 'Architect Leyla',
      story: 'We are reviving a five-hundred-year-old hamam. Every stone is documented, every cut matters.',
      lines: ['The skill is yours.', 'Center stone must be exact.'],
      thanks: 'Even the museum board sent congratulations!',
    },
    {
      title: 'Restaurant and flat',
      customer: 'Chef Ali',
      story: 'Restaurant downstairs, home upstairs. I cannot leave the stove, so the floors are yours.',
      lines: ['Keep your rhythm, master.', 'The kitchen must hold up.'],
      thanks: 'Lunch is on me, and the best plate is yours!',
    },
    {
      title: 'Caravanserai grand opening',
      customer: 'Guide Melis',
      story:
        'The old caravanserai is reopening! Courtyard, hamam, pool, cafe... you are the master of the grand finale.',
      lines: ['Opening day is close!', 'I could not sleep!'],
      thanks: 'History will remember you, master!',
    },
    {
      title: 'Retirement villa in Alanya',
      customer: 'Greta',
      story:
        'I taught maths in Hamburg for thirty years; now I have chosen the sun. I counted the cracks by the pool: exactly seventeen!',
      lines: ['Forty-five degrees, careful!', 'I can hardly wait!'],
      thanks: 'My grade: one hundred out of one hundred! And apple cake for the road.',
    },
    {
      title: 'Tile studio in Iznik',
      customer: 'Kenji',
      story: "I came from Kyoto to learn Iznik tiles. My studio floor must be as neat as my teacher's tiles.",
      lines: ['Measure three times.', 'Tea or matcha?'],
      thanks: "Even my teacher called it master's work. Thank you, arigato!",
    },
    {
      title: 'Boutique in Nişantaşı',
      customer: 'Amara',
      story:
        'I came from Lagos to Istanbul with my fabrics! The boutique opens on Friday, and the floor must be as stylish as the collection.',
      lines: ['The colours match perfectly!', 'Every piece must fit.'],
      thanks: "At the opening everyone asked about the floor first. My next collection is called 'Master'!",
    },
    {
      title: 'Painter house in Kaş',
      customer: 'Lucia',
      story:
        'I grew up in Puebla, Mexico, where houses are dressed in colourful tiles. I want my house in Kaş to feel the same!',
      lines: ['My palette, your cuts.', "Now the floor's turn."],
      thanks: 'I will turn this floor into a painting and sign your name in the corner!',
    },
    {
      title: 'Remote-work house on Bozcaada',
      customer: 'Arjun',
      story:
        'I came from Bengaluru. My office is far away, but the internet is right here. My home office and bathroom need some debugging.',
      lines: ['Everyone is watching you!', "I'm in a meeting, you're at work."],
      thanks: 'The whole team loves the floor. If only my code were as clean as your cuts!',
    },
    {
      title: 'Historic hamam restoration',
      customer: 'Master Hüseyin',
      story:
        'I have looked after these marble basins for forty years. The floor under the dome is yours: not one crack may stay.',
      lines: ['Know the stone, then cut.', 'Haste makes waste.'],
      thanks: 'Not even my own master could lay it like this. Bless your hands!',
    },
    {
      title: 'Stone mansion in Bodrum',
      customer: 'Sofia',
      story:
        'I am from Athens and fell in love with Bodrum. Courtyard, pool, columns... every cut must be exact, no extras.',
      lines: ['One cut, one chance.', 'Mind the columns!'],
      thanks: 'My courtyard looks like a museum. Efharisto, master!',
    },
    {
      title: "The master's final exam",
      customer: 'Teacher Nazlı',
      story:
        'I teach at the tile school. This house is your final exam: every room is hard, every cut is counted.',
      lines: ['Eyeballing is not enough.', 'The exam has begun!'],
      thanks: 'Congratulations, you are now a master of masters!',
    },
    {
      title: 'Restaurant kitchen in Karaköy',
      customer: 'Chef Murat',
      story:
        'My twenty-year-old restaurant is getting a new kitchen. Counters, pipes, columns... every corner is tight, every cut must be planned.',
      lines: ['Dinner service is coming!', 'Cut sharp, master.'],
      thanks: 'The kitchen is so clean the food tastes better! Dinner is on me.',
    },
    {
      title: 'A café from Seoul',
      customer: 'Min-ji',
      story:
        'I had a café in Seoul and now I am opening one in Istanbul. The floor must feel modern and warm.',
      lines: ['Would you like a latte?', 'Symmetry matters!'],
      thanks: 'Customers photograph the floor first. Kamsahamnida, master!',
    },
    {
      title: 'Boutique hotel in Çeşme',
      customer: 'Ms Elif',
      story:
        "The hotel's poolside and terraces must be ready for the season. Guests walk barefoot, so no sharp edge may remain.",
      lines: ['The season is here!', 'Mind the pool edge.'],
      thanks: 'Every room is booked this summer and everyone talks about the floor!',
    },
    {
      title: 'Century-old thermal bath in Bursa',
      customer: 'Rasim Agha',
      story:
        "The basins, pipes and domes of my grandfather's bath... every piece must suit the soul of the stone.",
      lines: ["Don't let the steam fool you.", 'Patience is half of mastery.'],
      thanks: 'My grandfather would be proud. Tea and Turkish delight are on me!',
    },
    {
      title: 'Marrakesh-style shop',
      customer: 'Youssef',
      story:
        'I am opening a shop for the rugs and lamps I bring from Morocco. The floor must be as striking as they are.',
      lines: ['Let the colours dance!', 'Every corner is a work of art.'],
      thanks: 'My shop looks like a Marrakesh bazaar. Shukran, master!',
    },
    {
      title: 'Stone courtyard in Mardin',
      customer: 'Leyla',
      story:
        'The courtyard of our stone house in Mardin has a fountain, columns and arches. The floor must become one with the stone.',
      lines: ['The colour of the stone is everything.', 'Look when the evening sun hits!'],
      thanks: 'Our courtyard is lovelier than ever. You will not leave without dessert!',
    },
    {
      title: "The grand master's trial",
      customer: 'Guild Master Kemal',
      story:
        "The final trial before the whole guild: every room is different, every cut is counted. Pass it and your name goes on the masters' wall.",
      lines: ['The whole guild is watching.', 'The last cut is the hardest.'],
      thanks: "Your name is on the masters' wall now. You are a true grand master!",
    },
  ],
  reactions: {
    3: [
      'Flawless! A master among masters.',
      'You could eat off this floor.',
      'I cannot believe my eyes, wonderful!',
    ],
    2: ['Really nice, bless your hands.', 'The grout suits it, I like it.', 'You know your craft, master.'],
    1: [
      'It works, master. Next time it will be even better.',
      'Not bad! Have some tea and rest your eyes.',
      'A bit of waste, but the floor is rock solid.',
    ],
  },
};

const STORIES: Readonly<Record<Locale, StoryCopy>> = { tr, en };

export const storyCopy = (locale: Locale = getLocale()): StoryCopy => STORIES[locale];

export function houseCopy(house: number, locale: Locale = getLocale()): HouseCopy {
  const list = STORIES[locale].houses;
  return list[Math.max(0, Math.min(list.length - 1, house))];
}

/** A reaction line for the results card; `pick` chooses among the variants deterministically. */
export function reactionLine(stars: 1 | 2 | 3, pick: number, locale: Locale = getLocale()): string {
  const lines = STORIES[locale].reactions[stars];
  return lines[Math.abs(Math.floor(pick)) % lines.length];
}
