const express = require('express');
const axios = require('axios');
const qs = require('qs');
const crypto = require('crypto');
const path = require('path');
const TelegramBot = require('node-telegram-bot-api');
const mongoose = require('mongoose');

const app = express();
const PORT = process.env.PORT || 3000;

const BOT_TOKEN = '8227789774:AAF7i2ggZF1VUiBdksDE3SrW2GD2c5wdYTY';
const ADMIN_IDS = [6186936436];
const START_IMAGE_URL = 'https://i.postimg.cc/d1kt2m2t/cd2e78d12f9f6be7ad12d49c3d26ff2d.jpg';

mongoose.connect('mongodb+srv://toshidev0:zcode22107@dbtxt.3dxoaud.mongodb.net/pyhost?retryWrites=true&w=majority', {
  useNewUrlParser: true,
  useUnifiedTopology: true
});

const userSchema = new mongoose.Schema({
  telegramId: Number,
  username: String,
  dailyCount: { type: Number, default: 0 },
  lastSentDate: Date,
  isAdmin: { type: Boolean, default: false }
});

const User = mongoose.model('User', userSchema);

const bot = new TelegramBot(BOT_TOKEN, { polling: true });

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function normalizeNumber(raw) {
  let number = raw.replace(/\D/g, '');
  if (number.startsWith('09')) return '+63' + number.slice(1);
  if (number.startsWith('9') && number.length === 10) return '+63' + number;
  if (number.startsWith('63') && number.length === 12) return '+' + number;
  if (number.startsWith('+63') && number.length === 13) return number;
  return null;
}

function generateDeviceId() {
  return crypto.randomBytes(8).toString('hex');
}

function randomUserAgent() {
  const agents = [
    'Dalvik/2.1.0 (Linux; Android 10; TECNO KE5 Build/QP1A.190711.020)',
    'Dalvik/2.1.0 (Linux; Android 11; Infinix X6810 Build/RP1A.200720.011)',
    'Dalvik/2.1.0 (Linux; Android 12; itel L6506 Build/SP1A.210812.016)',
    'Dalvik/2.1.0 (Linux; Android 14; TECNO KL4 Build/UP1A.231005.007)'
  ];
  return agents[Math.floor(Math.random() * agents.length)];
}

async function updateUserOnSend(telegramId, username) {
  const todayStr = new Date().toISOString().slice(0, 10);
  let user = await User.findOne({ telegramId });
  if (!user) {
    user = new User({ telegramId, username, dailyCount: 1, lastSentDate: new Date() });
  } else {
    const lastDateStr = user.lastSentDate ? user.lastSentDate.toISOString().slice(0, 10) : null;
    if (lastDateStr === todayStr) {
      user.dailyCount++;
    } else {
      user.dailyCount = 1;
    }
    user.lastSentDate = new Date();
    user.username = username;
  }
  if (ADMIN_IDS.includes(telegramId)) user.isAdmin = true;
  await user.save();
  return user;
}

bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  const username = (msg.from.username || msg.from.first_name || chatId).toUpperCase();
  const welcomeMsg = `
👋 HELLO ${username}!

WELCOME TO *APOLLO FREE TEXT PH*.

YOU CAN SEND FREE TEXTS TO ANY VALID PHILIPPINE NUMBER WITH THIS BOT.

USAGE:
/SEND <NUMBER> <MESSAGE> - SEND A FREE TEXT (MAX 10 PER DAY)
/STATS - VIEW YOUR USAGE

ENJOY! 🚀
`.toUpperCase();

  bot.sendPhoto(chatId, START_IMAGE_URL, {
    caption: `\`\`\`${welcomeMsg}\`\`\``,
    parse_mode: 'MarkdownV2'
  });
});

bot.onText(/\/send (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const username = (msg.from.username || msg.from.first_name || '').toString();
  const input = match[1].trim();
  const parts = input.split(' ');
  if (parts.length < 2) {
    return bot.sendMessage(chatId, 'USAGE: /SEND <NUMBER> <MESSAGE>'.toUpperCase());
  }
  const numberRaw = parts.shift();
  const messageRaw = parts.join(' ');
  const number = normalizeNumber(numberRaw);
  if (!number) return bot.sendMessage(chatId, 'INVALID NUMBER FORMAT. USE 09XXXXXXXXX OR +63XXXXXXXXXX.'.toUpperCase());

  let user = await User.findOne({ telegramId: chatId });
  if (!user) {
    user = new User({ telegramId: chatId, username, dailyCount: 0, lastSentDate: new Date(0) });
  }
  if (ADMIN_IDS.includes(chatId)) user.isAdmin = true;
  const todayStr = new Date().toISOString().slice(0, 10);
  const lastDateStr = user.lastSentDate ? user.lastSentDate.toISOString().slice(0, 10) : null;
  const dailyCount = lastDateStr === todayStr ? user.dailyCount : 0;

  if (!user.isAdmin && dailyCount >= 10) {
    return bot.sendMessage(chatId, 'YOU HAVE REACHED YOUR DAILY LIMIT OF 10 FREE TEXTS.'.toUpperCase());
  }

  const suffix = '-freed0m';
  const credits = '\n\nTHIS IS A FREE TEXT, OFFICIALLY DEVELOPED BY APOLLO @apolloft';
  const finalMessage = messageRaw.endsWith(suffix) ? `${messageRaw}${credits}` : `${messageRaw} ${suffix}${credits}`;

  const payload = [
    'free.text.sms',
    '412',
    number,
    'DEVICE',
    'fjsx9-G7QvGjmPgI08MMH0:APA91bGcxiqo05qhojnIdWFYpJMHAr45V8-kdccEshHpsci6UVaxPH4X4I57Mr6taR6T4wfsuKFJ_T-PBcbiWKsKXstfMyd6cwdqwmvaoo7bSsSJeKhnpiM',
    finalMessage,
    ''
  ];

  const postData = qs.stringify({
    humottaee: 'Processing',
    '$Oj0O%K7zi2j18E': JSON.stringify(payload),
    device_id: generateDeviceId()
  });

  const config = {
    method: 'POST',
    url: 'https://sms.m2techtronix.com/v13/sms.php',
    headers: {
      'User-Agent': randomUserAgent(),
      'Connection': 'Keep-Alive',
      'Accept-Encoding': 'gzip',
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept-Charset': 'UTF-8'
    },
    data: postData
  };

  try {
    await axios.request(config);
    await updateUserOnSend(chatId, username);
    bot.sendMessage(chatId, 'SMS SENT SUCCESSFULLY\n\nTHANK YOU FOR USING MY BOT - APOLLO'.toUpperCase());
  } catch (err) {
    bot.sendMessage(chatId, `ERROR SENDING SMS: ${(err.response?.data || err.message).toString().toUpperCase()}`);
  }
});

bot.onText(/\/stats/, async (msg) => {
  const chatId = msg.chat.id;
  const user = await User.findOne({ telegramId: chatId });
  if (!user) return bot.sendMessage(chatId, 'YOU HAVE NOT SENT ANY TEXTS YET.'.toUpperCase());
  if (ADMIN_IDS.includes(chatId)) {
    return bot.sendMessage(chatId, `👑 YOU ARE AN ADMIN.\n\nYOU HAVE UNLIMITED ACCESS.`.toUpperCase());
  }
  const todayStr = new Date().toISOString().slice(0, 10);
  const lastDateStr = user.lastSentDate ? user.lastSentDate.toISOString().slice(0, 10) : null;
  const count = lastDateStr === todayStr ? user.dailyCount : 0;
  bot.sendMessage(chatId, `USAGE TODAY:\nYOU HAVE SENT ${count} / 10 FREE TEXTS.`.toUpperCase());
});

bot.on('callback_query', async (callbackQuery) => {
  const chatId = callbackQuery.message.chat.id;
  const data = callbackQuery.data;
  if (data === 'help') {
    const helpMsg = `
HELP:

/SEND <NUMBER> <MESSAGE> - SEND FREE TEXT (MAX 10 PER DAY)
/STATS - SHOW USAGE STATS

ADMIN USERS HAVE UNLIMITED USAGE.
`.toUpperCase();
    bot.sendPhoto(chatId, START_IMAGE_URL, {
      caption: `\`\`\`${helpMsg}\`\`\``
    });
  } else if (data === 'check_usage') {
    let user = await User.findOne({ telegramId: chatId });
    if (!user) return bot.sendMessage(chatId, 'YOU HAVE NOT SENT ANY TEXTS YET.'.toUpperCase());
    if (ADMIN_IDS.includes(chatId)) {
      return bot.sendMessage(chatId, `👑 YOU ARE AN ADMIN.\n\nYOU HAVE UNLIMITED ACCESS.`.toUpperCase());
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    const lastDateStr = user.lastSentDate ? user.lastSentDate.toISOString().slice(0, 10) : null;
    const count = lastDateStr === todayStr ? user.dailyCount : 0;
    bot.sendMessage(chatId, `USAGE TODAY:\nYOU HAVE SENT ${count} / 10 FREE TEXTS.`.toUpperCase());
  }
  bot.answerCallbackQuery(callbackQuery.id);
});

bot.onText(/\/help/, (msg) => {
  const chatId = msg.chat.id;
  const helpMsg = `
HELP:

/SEND <NUMBER> <MESSAGE> - SEND FREE TEXT (MAX 10 PER DAY)
/STATS - SHOW USAGE STATS

ADMIN USERS HAVE UNLIMITED USAGE.
`.toUpperCase();
  bot.sendPhoto(chatId, START_IMAGE_URL, {
    caption: `\`\`\`${helpMsg}\`\`\``
  });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public/index.html'));
});

app.get('/api/users', async (req, res) => {
  const users = await User.find({}).sort({ lastSentDate: -1 });
  const formattedUsers = users.map(user => ({
    _id: user._id,
    telegramId: user.telegramId,
    username: user.username,
    dailyCount: user.dailyCount,
    lastSentDate: user.lastSentDate,
    isAdmin: user.isAdmin || ADMIN_IDS.includes(user.telegramId)
  }));
  res.json(formattedUsers);
});

app.get('/api/stats', async (req, res) => {
  const users = await User.find({});
  const todayStr = new Date().toISOString().slice(0, 10);
  const totalUsers = users.length;
  const totalTextsToday = users.reduce((acc, user) => {
    if (user.lastSentDate && user.lastSentDate.toISOString().slice(0, 10) === todayStr && !user.isAdmin) {
      return acc + user.dailyCount;
    }
    return acc;
  }, 0);
  const totalAdmins = users.filter(u => u.isAdmin || ADMIN_IDS.includes(u.telegramId)).length;
  res.json({ totalUsers, totalAdmins, totalTextsToday });
});

app.delete('/api/users/:id', async (req, res) => {
  try {
    await User.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to delete user' });
  }
});

app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
