import type { Food } from '@ayam/game/friends';

/**
 * Kalimat yang dipilih acak. Balon kata tampil sebentar, jadi pendek saja (lihat batasnya di tests/lines.test.ts).
 * Kalau menambah kalimat, jangan sampai kejadiannya jadi tidak jelas: siapa ditelan, nyawa sisa berapa, ayam dengar atau tidak.
 */
const LINES = {
  /** Mulai dikejar. */
  chased: ['Aaa!', 'Bukan aku!', 'Salah orang!', 'Mamaaa!', 'Kabuuur!', 'Kok aku sih!', 'Jangan aku!', 'Waduh!', 'Ampuuun!', 'Lari, lari!', 'Aku cuma lewat!', 'Dia lihat aku!', 'Pura-pura mati!', 'Gawat, gawat!', 'Kakiku mana, ya?', 'Nggak jadi piknik!', 'Bubar, bubar!', 'Eh, eh, eh!'],
  /** Kepatuk, nyawa masih lebih dari satu. */
  hurt: ['Aduh!', 'Woi, sakit!', 'Geli!', 'Pantatku!', 'Aw, aw, aw!', 'Penyok deh!', 'Sopan dikit dong!', 'Jangan dicicip!', 'Itu kepalaku!', 'Lecet nih!', 'Benjol!', 'Aku bukan sampel!', 'Paruhmu tajam!', 'Kok dipatuk!', 'Hilang secuil!'],
  /** Kepatuk, nyawa tinggal satu. */
  last: ['Aduh! Satu lagi habis!', 'Nyawaku sisa satu!', 'Sekali lagi, tamat!', 'Tinggal satu nyawa!', 'Sisa satu! Hati-hati!', 'Satu lagi, dadah!', 'Nyawa terakhir nih!', 'Sisa satu, hemat-hemat!', 'Habis ini nggak ada lagi!', 'Satu patukan lagi, bubar!'],
  /** Memakai skill. */
  skill: ['Jurus rahasia!', 'Nih, lihat!', 'Rasain jurusku!', 'Kejutan!', 'Tunggu tanggal mainnya!', 'Ini baru namanya aksi!'],
  /** Kulit kacang menahan patukan. */
  block: ['Keras kan?', 'Nggak mempan!', 'Paruhmu aman?', 'Untung berkulit!', 'Tok tok, siapa ya?', 'Coba lagi besok!'],
  /** Cuaca berganti. */
  cerah: ['Nah, cerah lagi!', 'Panas lagi, deh.', 'Matahari, hai!', 'Jemur badan dulu!', 'Silau, silau!', 'Pakai kacamata, ah!', 'Terang lagi, waduh!', 'Cuaca piknik!'],
  mendung: ['Kok gelap?', 'Mendung, nih.', 'Jemuranku!', 'Awannya cemberut.', 'Adem, enak.', 'Kayaknya mau turun.', 'Siap-siap payung!', 'Langitnya ngambek.'],
  hujan: ['Yah, hujan!', 'Basah, basah!', 'Payungku mana?', 'Mandi gratis!', 'Neduh di daun, yuk!', 'Hujaaan!', 'Aku lembek nanti!', 'Ayam takut air nggak?', 'Enaknya makan mi.', 'Kecipak kecipuk!'],
  salju: ['Lho, salju?!', 'Dingiiin!', 'Brrr!', 'Es serut gratis!', 'Kok bisa salju?', 'Bikin boneka, yuk!', 'Aku butuh syal!', 'Gigiku gemeretak!', 'Serasa di kulkas!', 'Ini kampung apa kutub?'],
  /** Memanggil teman saat main sendiri. */
  call: ['Woi!', 'Sini, cepet!', 'Ngumpet bareng yuk!', 'Ikut aku!', 'Psst, sini!', 'Merapat, gengs!', 'Ayo, jangan bengong!', 'Buruan sini!', 'Rombongan, kumpul!', 'Hei, ke sini!', 'Yang mau selamat, ikut!', 'Ayo pindah!'],
  /** Teriak saat main bareng. */
  shout: ['Woi!', 'Halo, ada orang?', 'Cek, cek, satu dua!', 'Uhuy!', 'Aku di sini!', 'Permisi!', 'Paket!', 'Yuhuuu!', 'Oiii!', 'Siapa takut!', 'Tes suara!', 'Assoy!'],
  /** Teriakannya terdengar ayam. */
  heard: ['Woi! Eh, ayamnya dengar.', 'Ups, ayamnya nengok.', 'Yah, ayamnya dengar.', 'Kekencengan, ayam dengar!', 'Ssst! Ayamnya ke sini!', 'Waduh, ayam ikut dipanggil.', 'Bukan kamu, Yam!', 'Salah panggil, ayam datang!', 'Yam, aku nggak manggil!', 'Mulutku! Ayamnya dengar.'],
  /** Teman ikut. */
  join: ['Ayo, {nama}!', '{nama}, ikut aku!', 'Sini, {nama}!', '{nama} gabung!', 'Rapat, {nama}!', 'Pelan-pelan, {nama}!', '{nama}, jangan berisik!', 'Nah, {nama} ketemu!', 'Pegangan, {nama}!', '{nama}, di belakangku!', 'Siap, {nama}?', 'Akhirnya, {nama}!'],
  /** Teman atau pemain lain ditelan. */
  gone: ['{nama} ditelan ayam.', '{nama} pindah ke perut ayam.', '{nama} jadi menu hari ini.', '{nama} dicaplok ayam.', '{nama} jadi camilan ayam.', '{nama} masuk paruh, nggak balik.', 'Ayamnya kenyang berkat {nama}.', '{nama} jadi bekal ayam.', '{nama} lagi dicerna.', 'Selamat jalan, {nama}. Ditelan ayam.', '{nama} jadi calon telur.', '{nama} telat ngumpet, ketelan.', '{nama} habis sekali telan.', 'Hap! {nama} ketelan.', '{nama} resmi jadi pakan.', '{nama} sekarang bagian dari ayam.'],

  /** Adegan ditelan: tertangkap, memohon, lalu dilempar ke atas. */
  caught: ['Aaaaa!', 'Tolooong!', 'Eh, turunin!', 'Lepasin!', 'Tidaaak!', 'Kok tinggi?!', 'Mamaaa!', 'Waaaa!', 'Yah, ketangkep!', 'Hei, hei, hei!'],
  beg: ['Aku nggak enak, sumpah!', 'Aku udah basi!', 'Aku jatuh dari kemarin!', 'Makan yang itu aja!', 'Belum lima menit, lho!', 'Aku bikin seret!', 'Kamu kan lagi diet!', 'Aku punya cicilan!', 'Kita bisa ngobrol dulu!', 'Aku belum pamit!', 'Aku cuma figuran!', 'Kenalan dulu dong!', 'Aku kecil, nggak kenyang!', 'Besok aja, gimana?', 'Aku alergi paruh!', 'Itu ada cacing, tuh!', 'Aku belum cuci badan!', 'Udah lewat tanggalnya!', 'Aku hiasan doang!', 'Kita kan tetangga!'],
  toss: ['Huaaa!', 'Aku terbaaang!', 'Dadaaah!', 'Tinggi amat!', 'Pemandangannya bagus!', 'Wiiii, eh, aaa!', 'Pusiiing!', 'Aku burung sekarang!', 'Belum siaaap!', 'Mendarat di mana?!'],
  snap: ['Hap!', 'Nyam!', 'Caplok!', 'Lep!', 'Glek!', 'Am!', 'Kres!', 'Slurp!'],
  full: ['Kenyang!', 'Nyam nyam!', 'Tambah!', 'Kurang garam!', 'Lagi dong!', 'Sedap!', 'Mantap!', 'Nagih!', 'Ludes!', 'Lumayan!', 'Enak juga!', 'Maknyus!', 'Mana lagi?', 'Bungkus satu!', 'Sendawa dulu!'],

  /** Adegan magrib: ayam ngamuk karena gagal makan, lalu mengancam dari pintu kandang. */
  robbed: ['Dikit lagi, lho!', 'Nggak adil!', 'Belum kenyang!', 'Wasit, curang!', 'Lima menit lagi!', 'Itu makananku!', 'Udah kebuka paruhnya!', 'Kok udah magrib?!', 'Siapa yang pukul bedug?!', 'Aku belum makan!', 'Tinggal hap doang!', 'Mataharinya curang!'],
  grudge: ['Awas kamu besok!', 'Besok kamu sarapanku!', 'Aku ingat mukamu!', 'Tunggu subuh, ya!', 'Urusan kita belum selesai!', 'Besok aku bawa teman!', 'Aku nggak akan tidur!', 'Kamu kutandai!', 'Besok nggak ada ampun!', 'Subuh aku balik!'],
  /** Adegan selamat: mengintip, lega, lalu pesta. */
  peek: ['Udah pergi?', 'Udah aman?', 'Ayamnya mana?', 'Halo? Yam?', 'Beneran pulang?', 'Boleh keluar?', 'Sepi, nih.', 'Jangan-jangan jebakan?'],
  safe: ['Selamat!', 'Aman!', 'Fiuh!', 'Masih hidup!', 'Aku utuh!', 'Lega!', 'Yes, pulang dia!', 'Nggak nyangka!', 'Napas dulu!', 'Lolos!'],
  cheer: ['Horeee!', 'Besok lagi ya!', 'Masih utuh!', 'Pesta, pesta!', 'Goyang dulu!', 'Merdeka!', 'Ayamnya zonk!', 'Kita hebat!', 'Yuhuuu!', 'Tidur nyenyak nih!', 'Siapa yang jago?', 'Asyiiik!'],
  alone: ['Tinggal aku?', 'Yang lain mana?', 'Kok sepi?', 'Halo, teman-teman?', 'Cuma aku nih?', 'Eh, sendirian?', 'Aku yang terakhir?', 'Pada ke mana?'],
  champion: ['Aku menang!', 'Juaranya aku!', 'Mana pialanya?', 'Minggir, juara lewat!', 'Raja ngumpet!', 'Tepuk tangan dong!', 'Foto dulu, foto!', 'Makasih, semuanya!', 'Aku legenda!', 'Hadiahnya apa?'],
  again: ['Nggak ketelan!', 'Masih lengkap!', 'Ayam aja kalah!', 'Coba lagi, Yam!', 'Lincah kan?', 'Rahasianya ngumpet!', 'Siapa berani?', 'Belum pernah seutuh ini!'],

  /** Judul hasil. Kalahnya dibagi menurut lama bertahan. */
  early: ['Jadi sarapan.', 'Baru juga mulai.', 'Numpang lewat.', 'Datang, dilihat, ditelan.', 'Cepat saji.', 'Ayamnya belum keringetan.', 'Rekor tercepat ke perut.', 'Pembuka selera.', 'Belum sempat kenalan.', 'Layanan antar ke paruh.', 'Pemanasan dulu, ya.', 'Itu tadi latihan, kan?'],
  middle: ['Jadi makan siang.', 'Lumayan, buat ayamnya.', 'Menu utama hari ini.', 'Perlawanan yang gurih.', 'Setengah jalan, setengah matang.', 'Ayam satu, kamu nol.', 'Ngumpetnya kurang dalam.', 'Usaha bagus, rasa juga.', 'Istirahat siang di perut.', 'Kurang satu daun lagi.', 'Ayamnya kasih bintang lima.', 'Sudah capek, ketelan pula.'],
  late: ['Tinggal sedikit lagi.', 'Magrib udah di depan mata.', 'Ayamnya ikut deg-degan.', 'Jadi makan malam.', 'Nyaris! Nyaris banget.', 'Mataharinya kelamaan.', 'Kandangnya udah kebuka, lho.', 'Sakitnya di sini.', 'Hampir jadi legenda.', 'Dikit lagi, eh, hap.', 'Pencuci mulut paling alot.', 'Ayamnya sampai lembur.'],
  /** Selamat bersama semua teman, selamat tapi sempat ketahuan, dan tidak pernah ketahuan. */
  everyone: ['Selamat semua!', 'Rombongan utuh!', 'Nggak ada yang tertinggal!', 'Satu piring, selamat semua!', 'Ayam pulang gigit jari.', 'Paket lengkap!', 'Ketua rombongan terbaik.', 'Semua hadir, semua utuh!'],
  spotted: ['Selamat sampai magrib.', 'Lecet dikit, yang penting utuh.', 'Ayamnya kalah lari.', 'Licin juga kamu.', 'Nyaris, tapi selamat.', 'Ayam pulang lapar.', 'Batal jadi pakan.', 'Ayamnya zonk hari ini.', 'Jantung aman?', 'Besok ayamnya bawa kacamata.'],
  unseen: ['Ayam nggak pernah tahu.', 'Kamu ini hantu, ya?', 'Ninja kelas camilan.', 'Ngumpet tingkat master.', 'Ayamnya kira kamu kerikil.', 'Sunyi, senyap, selamat.', 'Siapa? Nggak ada siapa-siapa.', 'Ayam: "Perasaan tadi ada."', 'Menghilang secara profesional.', 'Daun aja nggak sadar.'],

  /** Penjelasan di bawah judul. */
  byHen: ['Kamu ditelan ayam.', 'Kamu ditelan ayam, tanpa dikunyah.', 'Kamu sekarang bagian dari ayam.', 'Ayam menelanmu, lalu joget.', 'Ditelan ayam. Ayamnya bilang makasih.', 'Kamu masuk ke ayam. Jalan keluarnya jauh.', 'Ditelan ayam. Besok mungkin jadi telur.', 'Paruh ayam lebih cepat dari kamu.', 'Ayam menang, kamu dimakan.', 'Ditelan ayam bulat-bulat.', 'Ayamnya nggak minta izin dulu.', 'Perut ayam: gelap, hangat, ramai.'],
  byRooster: ['Kamu ditelan jago.', 'Jago menelanmu, lalu pamer jengger.', 'Ditelan jago. Setidaknya yang paling ganteng.', 'Jago lebih cepat, sudah dibilang.', 'Namanya juga jago.', 'Ditelan jago tanpa basa-basi.', 'Jago satu, kamu nol.', 'Kamu jadi tenaga buat kukuruyuk besok.', 'Jago menelanmu sambil gaya.', 'Kalah sama jago itu wajar.'],
  withFriends: ['Kamu dan {n} teman lolos. Ayam masuk kandang.', 'Kamu dan {n} teman utuh. Ayamnya manyun.', '{n} teman berutang nyawa sama kamu.', 'Kamu bawa {n} teman sampai magrib.', '{n} teman ikut selamat. Traktir, dong.', 'Ayam tidur lapar. Kamu dan {n} teman pesta.'],
  byMyself: ['Kamu lolos sendirian. Ayam masuk kandang.', 'Lolos sendirian. Temannya mana?', 'Kamu selamat, sendirian, dan agak sepi.', 'Solo karier sampai magrib.', 'Ayam tidur lapar. Kamu tidur sendiri.', 'Selamat sendirian. Yang lain titip salam.'],
} satisfies Record<string, string[]>;

export type Moment = keyof typeof LINES;

/** Kalimat khusus karakter, dicampur dengan yang umum. */
const OWN: Record<Food, Partial<Record<Moment, string[]>>> = {
  rice: {
    skill: ['Aku cuma beras biasa...', 'Krik, krik.', 'Nggak ada siapa-siapa!'],
    chased: ['Aku belum matang!', 'Aku cuma sebutir!'],
    hurt: ['Jadi menir deh!', 'Aku patah!'],
    beg: ['Masak dulu dong!', 'Aku masih mentah!', 'Lauknya mana?', 'Satu butir mana kenyang!'],
    full: ['Kurang lauk!', 'Pulen!'],
    cheer: ['Nggak jadi bubur!'],
    byHen: ['Belum jadi nasi, udah ditelan ayam.'],
  },
  bread: {
    skill: ['Itu, makan yang itu!', 'Prasmanan dibuka!', 'Remah gratis!'],
    chased: ['Remahku rontok!', 'Aku cuma remah!'],
    hurt: ['Aku rontok!', 'Pinggiranku!'],
    beg: ['Aku udah keras!', 'Olesin mentega dulu!', 'Aku ada jamurnya!', 'Aku bikin seret, lho!'],
    full: ['Seret!', 'Empuk!'],
    cheer: ['Masih empuk!'],
    byHen: ['Ditelan ayam, tanpa selai.'],
  },
  corn: {
    skill: ['Minggir, minggir!', 'Nggelundung!', 'Remnya mana?!'],
    chased: ['Aku dipipil!', 'Cari jagung lain!'],
    hurt: ['Kulit ariku!', 'Bopeng deh!'],
    beg: ['Aku nyelip di paruh, lho!', 'Bakar dulu dong!', 'Aku mau jadi popcorn!', 'Aku jagung hias!'],
    full: ['Manis!', 'Nyelip!'],
    cheer: ['Jagung jagoan!'],
    byHen: ['Jagung memang favorit ayam. Maaf, ya.'],
  },
  peanut: {
    skill: ['Mode kulit keras!', 'Sini, patuk aja!', 'Pakai helm dulu!'],
    chased: ['Dikacangin aja dong!', 'Aku keras, lho!'],
    hurt: ['Kulitku retak!', 'Pinggangku!'],
    beg: ['Kupas dulu, capek kan?', 'Aku bikin jerawatan!', 'Isinya kosong, sumpah!', 'Kacang lupa kulitnya, nih!'],
    full: ['Gurih!', 'Renyah!'],
    cheer: ['Ayamnya dikacangin!'],
    byHen: ['Ditelan ayam, sama kulit-kulitnya.'],
  },
  seed: {
    skill: ['Itu cuma kulitku!', 'Ganti baju dulu!', 'Kulitnya buat kamu!'],
    chased: ['Aku camilan orang!', 'Aku isinya dikit!'],
    hurt: ['Belangku luntur!', 'Kulitku kebuka!'],
    beg: ['Kupas dulu, ribet kan?', 'Aku kebanyakan kulit!', 'Tanam aja, jadi bunga!', 'Isiku cuma seupil!'],
    full: ['Kulitnya, puh!', 'Asin!'],
    cheer: ['Calon bunga matahari!'],
    byHen: ['Ditelan ayam. Kulitnya nggak dibuang.'],
  },
  popcorn: {
    skill: ['Meletup!', 'Pop!', 'Terbang dulu!'],
    chased: ['Filmnya belum mulai!', 'Aku mau ke bioskop!'],
    hurt: ['Aku kempes!', 'Menteganya luber!'],
    beg: ['Aku udah melempem!', 'Beli tiket dulu!', 'Aku rasa karton!', 'Karamelnya habis!'],
    full: ['Kriuk!', 'Asin manis!'],
    cheer: ['Tamat, bahagia!'],
    byHen: ['Ditelan ayam sebelum filmnya mulai.'],
  },
  chili: {
    skill: ['Level sepuluh!', 'Pedes, pedes, pedes!', 'Mau sambal?'],
    chased: ['Awas, pedes!', 'Nanti kamu sakit perut!'],
    hurt: ['Rasain, pedes kan?', 'Tangkaiku!'],
    beg: ['Aku pedes, lho!', 'Siapin air dulu!', 'Level sepuluh, lho!', 'Nanti kamu mules!'],
    full: ['Huh hah!', 'Pedeees!'],
    cheer: ['Pedasnya menang!'],
    byHen: ['Ditelan ayam. Ternyata ayam nggak ngerasa pedes.'],
  },
  worm: {
    skill: ['Turun dulu, ya!', 'Lewat bawah aja!', 'Permisi, gali dulu!'],
    chased: ['Kakiku kebanyakan!', 'Aku bukan mi!'],
    hurt: ['Ruasku!', 'Aku geli, tahu!'],
    beg: ['Aku calon kupu-kupu!', 'Tunggu aku jadi kepompong!', 'Aku berbulu, gatal!', 'Sayapku lagi diproses!'],
    full: ['Kenyal!', 'Protein!'],
    cheer: ['Besok jadi kupu-kupu!'],
    byHen: ['Ditelan ayam. Batal jadi kupu-kupu.'],
  },
};

/** Seberapa sering kalimat khusus yang keluar, kalau ada. */
const OWN_SHARE = 0.4;

const left = new Map<string[], string[]>();
const latest = new Map<string[], string>();

/** Ambil acak tanpa mengulang sampai semuanya terpakai, dan putaran baru tidak dibuka dengan kalimat terakhir. */
function draw(pool: string[], random: () => number): string {
  let rest = left.get(pool);
  if (!rest?.length) left.set(pool, (rest = pool.filter((l) => pool.length === 1 || l !== latest.get(pool))));
  const [line] = rest.splice(Math.floor(random() * rest.length), 1);
  latest.set(pool, line);
  return line;
}

export function line(moment: Moment, food: Food, fill: { nama?: string; n?: number } = {}, random: () => number = Math.random): string {
  const own = OWN[food][moment];
  const text = draw(own && random() < OWN_SHARE ? own : LINES[moment], random);
  return text.replace(/\{(nama|n)\}/g, (_, key: 'nama' | 'n') => String(fill[key] ?? ''));
}

/** Semua kalimat, untuk diperiksa di tes. */
export const everyLine = (): [Moment, string][] => [LINES, ...Object.values(OWN)].flatMap((set) => Object.entries(set).flatMap(([m, all]) => all.map((l): [Moment, string] => [m as Moment, l])));
