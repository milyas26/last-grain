import { FOODS } from '@ayam/game/protocol';
import { connect } from './bot.ts';

// Teman bot untuk mencoba sendirian: npm run bots -- KODE 3
const [code, count = '3'] = process.argv.slice(2);
if (!code) throw new Error('Pakai: npm run bots -- KODE [jumlah]');
const url = process.env.SERVER ?? 'ws://127.0.0.1:3000/main';
const names = ['Menir', 'Pipil', 'Remah', 'Ketan', 'Kulit', 'Dedak', 'Bulir', 'Gabah', 'Sekam'];

for (let i = 0; i < Math.min(9, Number(count)); i++) {
  const { bot, socket } = await connect(url);
  bot.send({ t: 'join', code: code.toUpperCase(), name: names[i], food: FOODS[i % FOODS.length] });
  const timer = setInterval(() => {
    if (bot.refusals.length) console.log(names[i], 'ditolak:', bot.refusals[0]);
    // Tinggalkan ruangan kalau semua orang sungguhan sudah pergi.
    if (bot.refusals.length || bot.room?.members.every((m) => names.includes(m.name))) return socket.close();
    bot.play();
  }, 50);
  socket.onclose = () => clearInterval(timer);
}
