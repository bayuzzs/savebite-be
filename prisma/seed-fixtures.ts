// All businesses, people and addresses below are fictional local-development fixtures.
export const photo = {
  url: "https://images.unsplash.com/photo-1680675027408-7232d86cbc47?auto=format&fit=crop&w=1000&q=80",
  source: "https://unsplash.com/photos/a-white-plate-topped-with-rice-and-veggies-TWBfWMIc3Ec",
  author: "R Eris",
};
export const accounts = [
  { id: "33333333-3333-4333-8333-333333333331", email: "dapur.pagi@soresaji.test", name: "Ayu Lestari", role: "MERCHANT" as const },
  { id: "33333333-3333-4333-8333-333333333332", email: "rantang.kampus@soresaji.test", name: "Fajar Pratama", role: "MERCHANT" as const },
  { id: "33333333-3333-4333-8333-333333333333", email: "kedai.selera@soresaji.test", name: "Dimas Saputra", role: "MERCHANT" as const },
  { id: "33333333-3333-4333-8333-333333333334", email: "saji.rumahan@soresaji.test", name: "Maya Anggraini", role: "MERCHANT" as const },
  { id: "33333333-3333-4333-8333-333333333335", email: "nabila@soresaji.test", name: "Nabila Putri", role: "BUYER" as const },
  { id: "33333333-3333-4333-8333-333333333336", email: "reza@soresaji.test", name: "Reza Ramadhan", role: "BUYER" as const },
];
export const restaurants = [
  { id: "22222222-2222-4222-8222-222222222223", name: "Dapur Pagi", address: "Area kuliner Batam Centre, Batam — alamat simulasi", ownerUserId: accounts[0]!.id },
  { id: "22222222-2222-4222-8222-222222222224", name: "Rantang Kampus", address: "Kawasan Taman Raya, Batam Centre — alamat simulasi", ownerUserId: accounts[1]!.id },
  { id: "22222222-2222-4222-8222-222222222225", name: "Kedai Selera", address: "Area Bukit Raya, Batam Centre — alamat simulasi", ownerUserId: accounts[2]!.id },
  { id: "22222222-2222-4222-8222-222222222226", name: "Saji Rumahan", address: "Kawasan Sukajadi, Batam — alamat simulasi", ownerUserId: accounts[3]!.id },
];
export const menus = [
  [
    ["Nasi ayam kecap", "Nasi putih, ayam kecap, tumis sayur dan sambal terpisah.", 28000, 14000, 8, "Kedelai dan gluten dari kecap. Dapur juga mengolah telur."],
    ["Nasi telur balado", "Telur balado dengan nasi, tempe dan sayur harian.", 22000, 10000, 10, "Telur dan kedelai. Dapat terpapar gluten."],
    ["Paket ayam sambal matah", "Ayam berbumbu dengan nasi dan sambal matah terpisah.", 32000, 15000, 6, "Dapur mengolah telur, kedelai dan seafood."],
    ["Nasi ikan bumbu kuning", "Ikan bumbu kuning, nasi dan sayur untuk satu porsi.", 30000, 14000, 7, "Ikan. Dapat terpapar kedelai dan gluten."],
    ["Paket nasi lauk pilihan", "Paket lauk harian yang sedang disiapkan untuk jadwal berikutnya.", 26000, 12000, 5, "Komposisi alergen belum dipastikan. Tanyakan kepada mitra."],
  ],
  [
    ["Nasi goreng kampus", "Nasi goreng dengan telur, acar dan kerupuk terpisah.", 25000, 12000, 12, "Telur, kedelai, gluten. Kerupuk dapat mengandung udang."],
    ["Nasi ayam teriyaki", "Ayam teriyaki, nasi dan tumis wortel buncis.", 30000, 14000, 8, "Kedelai dan gluten. Dapur mengolah telur."],
    ["Nasi tempe orek", "Nasi, tempe orek, telur dan sayur untuk makan hemat.", 20000, 9000, 9, "Kedelai dan telur. Dapat terpapar gluten."],
    ["Paket nasi ayam lada hitam", "Ayam lada hitam dengan nasi putih dan sayuran.", 32000, 15000, 6, "Kedelai dan gluten dari saus."],
    ["Nasi goreng spesial besok", "Penawaran untuk jadwal pengambilan berikutnya.", 28000, 13000, 10, "Telur, kedelai, gluten. Kerupuk dapat mengandung udang."],
  ],
  [
    ["Nasi ayam penyet", "Ayam penyet, nasi, lalapan dan sambal terpisah.", 30000, 14000, 7, "Dapur mengolah telur, kedelai dan ikan."],
    ["Nasi lele sambal ijo", "Lele, nasi, sayur dan sambal ijo terpisah.", 26000, 12000, 8, "Ikan. Dapat terpapar kedelai."],
    ["Nasi ayam kremes", "Ayam dengan kremesan, nasi dan lalapan.", 32000, 15000, 5, "Gluten dan telur pada kremesan."],
    ["Nasi tahu tempe sambal", "Nasi dengan tahu, tempe, sayur dan sambal.", 20000, 9000, 10, "Kedelai. Dapat terpapar telur dan gluten."],
    ["Paket ikan sambal merah", "Penawaran dihentikan karena persediaan lauk tidak dapat diserahkan.", 30000, 14000, 4, "Ikan. Dapur juga mengolah kedelai."],
  ],
  [
    ["Nasi ayam suwir", "Ayam suwir berbumbu, nasi dan sayur harian.", 27000, 12000, 8, "Dapur mengolah telur, kedelai dan gluten."],
    ["Nasi rendang rumahan", "Rendang, nasi, daun singkong dan sambal terpisah.", 38000, 18000, 5, "Dapat terpapar kedelai, telur dan gluten."],
    ["Nasi ayam kari", "Ayam kari, nasi dan kentang berbumbu.", 30000, 14000, 6, "Dapur mengolah susu, kedelai dan telur."],
    ["Nasi capcay telur", "Nasi dengan capcay sayur dan telur.", 24000, 11000, 9, "Telur, kedelai dan gluten dari saus."],
    ["Nasi ayam bakar sore kemarin", "Contoh riwayat penawaran yang batas pengambilannya telah berakhir.", 30000, 14000, 4, "Kedelai dan gluten. Dapur juga mengolah telur."],
  ],
] as const;

export const offerId = (restaurant: number, menu: number) =>
  `55555555-5555-4555-8555-${String(restaurant * 5 + menu + 1).padStart(12, "0")}`;
