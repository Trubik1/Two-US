import { api } from 'sdk';

const APP_URL = 'https://app9127420400.tgcloud.ai';

export default async function (message, ctx) {
  const chatId = message.chat.id;

  try {
    await api.setChatMenuButton({
      chat_id: chatId,
      menu_button: {
        type: 'web_app',
        text: 'Two Us',
        web_app: { url: APP_URL }
      }
    });
  } catch (e) {
    // best-effort menu button setup
  }

  await api.sendMessage({
    chat_id: chatId,
    text: `👋 <b>Добро пожаловать в Two Us!</b>\n\nКаждый день один глубокий вопрос для вас двоих со слепыми ответами 🔒✨\n\nОтвет откроется только когда ответят оба партнера.\n\nНажмите кнопку ниже, чтобы открыть приложение:`,
    parse_mode: 'HTML',
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: '✨ Открыть Two Us',
            web_app: { url: APP_URL }
          }
        ]
      ]
    }
  });
}
