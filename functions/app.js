// 5korea.uk/app — камера навелась на код, и человек сразу в нужном магазине.
//
// ВАЖНО, ПОЧЕМУ ИМЕННО ТАК. Первая попытка выбирала магазин скриптом на самой
// странице — iOS считает переход, начатый скриптом, попыткой открыть чужое
// приложение и спрашивает разрешение. Лишний диалог на пути к установке.
//
// Теперь магазин выбирает сервер и отвечает обычным перенаправлением: для
// браузера это переход по ссылке, а apps.apple.com и play.google.com система
// открывает в своих приложениях сама, без вопросов.
//
// Кэш выключен намеренно: страница отдаёт разное разным устройствам, и
// закэшированный ответ увёл бы половину людей не туда.
//
// 19.12: ссылки партнёров — 5korea.uk/app?r=КОД (латиница/цифры, до 32 знаков).
// Каждый переход с кодом засчитывается панели (app.5korea.uk/api/ref-click,
// раздел «Ссылки партнёров»), а код передаётся магазинам:
//   Google Play — в referrer (utm_source=КОД), видно в Play Console → «Привлечение пользователей»;
//   App Store  — ct=КОД (кампания) + pt (токен провайдера из App Store Connect →
//                Аналитика → Кампании). Пока APPLE_PT пуст, Apple кампанию не учтёт,
//                но наш счётчик переходов работает.
const IOS = 'https://apps.apple.com/app/id6787089751';
const ANDROID = 'https://play.google.com/store/apps/details?id=kr.korea5.kompass_app';
const APPLE_PT = ''; // заполнить из App Store Connect, когда будет
const CLICK_URL = 'https://app.5korea.uk/api/ref-click';
// превью ссылок (Instagram, Telegram, WhatsApp и т.п.) и поисковики — не люди, не считаем
const BOT = /bot|crawl|spider|preview|facebookexternalhit|facebot|whatsapp|telegram|slack|discord|kakaotalk-scrap|curl|wget|python|headless/i;

function storeUrl(base, code, ios) {
  if (!code) return base;
  if (ios) {
    if (!APPLE_PT) return base;
    return `${base}?pt=${APPLE_PT}&ct=${encodeURIComponent(code)}&mt=8`;
  }
  const ref = `utm_source=${code}&utm_medium=partner&utm_campaign=${code}`;
  return `${base}&referrer=${encodeURIComponent(ref)}`;
}

export async function onRequest(context) {
  const ua = context.request.headers.get('user-agent') || '';
  const url = new URL(context.request.url);
  const raw = (url.searchParams.get('r') || '').toLowerCase();
  const code = /^[a-z0-9_-]{1,32}$/.test(raw) ? raw : '';
  const ios = /iPad|iPhone|iPod/i.test(ua);
  const android = !ios && /Android/i.test(ua);

  if (code && !BOT.test(ua) && !url.searchParams.has('page')) {
    // в фоне: человек не ждёт ответа панели, и падение панели не мешает перейти в магазин
    context.waitUntil(fetch(CLICK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-client-ip': context.request.headers.get('cf-connecting-ip') || '' },
      body: JSON.stringify({ r: code, p: ios ? 'ios' : android ? 'android' : 'other' }),
    }).catch(() => {}));
  }

  // ?page=1 — открыть саму страницу с телефона, не улетая в магазин
  if (!url.searchParams.has('page')) {
    const to = ios ? storeUrl(IOS, code, true) : android ? storeUrl(ANDROID, code, false) : null;
    if (to) {
      return new Response(null, {
        status: 302,
        headers: {
          'Location': to,
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Vary': 'User-Agent',
        },
      });
    }
  }
  const res = await context.next();
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  out.headers.set('Vary', 'User-Agent');
  return out;
}
