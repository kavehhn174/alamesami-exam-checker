const TELEGRAM_MAX_LENGTH = 4096;

export function createConsoleLogger() {
  return {
    log(message) {
      console.log(message);
    },
    async flush() {},
  };
}

export function createTelegramLogger(env) {
  let sendChain = Promise.resolve();

  const sendToTelegram = (message) => {
    const text =
      message.length > TELEGRAM_MAX_LENGTH
        ? `${message.slice(0, TELEGRAM_MAX_LENGTH - 3)}...`
        : message;

    sendChain = sendChain.then(() =>
      sendMessage(env, text).catch((error) => {
        console.error('Telegram log failed:', error.message);
      }),
    );
  };

  return {
    log(message) {
      console.log(message);
      sendToTelegram(message);
    },
    async flush() {
      await sendChain;
    },
  };
}

export async function sendMessage(env, text, chatId = env.TELEGRAM_CHAT_ID) {
  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Telegram API error (${response.status}): ${body}`);
  }
}

export async function sendBookingAlert(env, exam, result) {
  const message =
    `🎉 Exam booked!\n\n` +
    `📚 ${exam.courseName}\n` +
    `📅 ${exam.examDate}` +
    (exam.examTime ? ` ⏰ ${exam.examTime}` : '') +
    `\n✅ ${result.details}\n\n` +
    `🛑 Checker stopped — no more checks will run.\n\n` +
    `🔗 https://almaesami.unibo.it/`;

  await sendMessage(env, message);
}

export async function sendErrorAlert(env, message) {
  await sendMessage(env, `❌ Checker error:\n${message}`);
}

function isAuthorizedChat(env, chatId) {
  return String(chatId) === String(env.TELEGRAM_CHAT_ID);
}

export async function handleTelegramUpdate(env, update) {
  const message = update.message;
  if (!message?.text) return;

  const chatId = message.chat.id;
  if (!isAuthorizedChat(env, chatId)) {
    console.log(`Ignoring message from unauthorized chat: ${chatId}`);
    return;
  }

  const text = message.text.trim();

  if (text === '/start') {
    await sendMessage(
      env,
      '🤖 AlmaEsami slot checker is running on Cloudflare Workers.\n\n' +
        '🎯 When a free slot opens, I book it for you automatically.\n\n' +
        '📌 Commands:\n' +
        '/status — last check results\n' +
        '/check — run a check now',
      chatId,
    );
    return;
  }

  if (text === '/status') {
    const { loadExams } = await import('./config.js');
    const { getExamState } = await import('./state.js');
    const { formatStatusLine } = await import('./message-format.js');

    const exams = loadExams(env);
    const lines = [];
    for (const exam of exams) {
      lines.push(formatStatusLine(exam, await getExamState(env, exam.id)));
    }

    await sendMessage(env, lines.join('\n\n') || '📭 No exams configured.', chatId);
    return;
  }

  if (text === '/check') {
    await sendMessage(env, '▶️ Running check now...', chatId);
    return 'run-check';
  }
}
