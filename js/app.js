(() => {
  'use strict';

  const YEAR = 2026;
  const MONTHS = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
  const MONTHS_FULL = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу'];
  const $ = (id) => document.getElementById(id);

  const state = {
    files: [],
    cancelled: false,
    analysisRunning: false,
    result: null
  };

  const els = {
    uploadView: $('uploadView'), processingView: $('processingView'), resultsView: $('resultsView'),
    dropzone: $('dropzone'), fileInput: $('fileInput'), chooseFiles: $('chooseFiles'),
    filesSection: $('filesSection'), fileList: $('fileList'), fileCount: $('fileCount'),
    clearFiles: $('clearFiles'), analyzeButton: $('analyzeButton'), uploadError: $('uploadError'),
    processingTitle: $('processingTitle'), processingDescription: $('processingDescription'),
    progressFill: $('progressFill'), progressLabel: $('progressLabel'), progressPercent: $('progressPercent'),
    cancelButton: $('cancelButton'), processingError: $('processingError'), backButton: $('backButton')
  };

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 Б';
    const units = ['Б', 'КБ', 'МБ', 'ГБ'];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const value = bytes / (1024 ** index);
    return `${value.toLocaleString('ru-RU', { maximumFractionDigits: index === 0 ? 0 : 1 })} ${units[index]}`;
  }

  function setError(message) {
    els.uploadError.textContent = message;
    els.uploadError.hidden = !message;
  }

  function iconMarkup() {
    return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 3.75h7l4 4v12.5H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z" stroke="currentColor" stroke-width="1.6"/><path d="M14 3.75v4h4M8.5 13h7M8.5 16.5h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  }

  function renderFiles() {
    els.fileList.innerHTML = '';
    els.filesSection.hidden = state.files.length === 0;
    els.analyzeButton.disabled = state.files.length === 0 || state.analysisRunning;
    els.fileCount.textContent = `${state.files.length} ${plural(state.files.length, 'файл', 'файла', 'файлов')}`;

    state.files.forEach((file, index) => {
      const li = document.createElement('li');
      li.className = 'file-item';
      const icon = document.createElement('span');
      icon.className = 'file-icon';
      icon.innerHTML = iconMarkup();
      const details = document.createElement('div');
      details.className = 'file-details';
      const name = document.createElement('div');
      name.className = 'file-name';
      name.textContent = file.name;
      const size = document.createElement('div');
      size.className = 'file-size';
      size.textContent = formatBytes(file.size);
      details.append(name, size);
      const remove = document.createElement('button');
      remove.className = 'remove-file';
      remove.type = 'button';
      remove.setAttribute('aria-label', `Удалить ${file.name}`);
      remove.textContent = '×';
      remove.addEventListener('click', () => {
        state.files.splice(index, 1);
        renderFiles();
        setError('');
      });
      li.append(icon, details, remove);
      els.fileList.append(li);
    });
  }

  function plural(number, one, few, many) {
    const n = Math.abs(number) % 100;
    const last = n % 10;
    if (n > 10 && n < 20) return many;
    if (last > 1 && last < 5) return few;
    if (last === 1) return one;
    return many;
  }

  function addFiles(fileList) {
    const incoming = Array.from(fileList || []);
    const rejected = [];
    incoming.forEach((file) => {
      if (!file.name.toLowerCase().endsWith('.zip')) {
        rejected.push(file.name);
        return;
      }
      const duplicate = state.files.some((existing) => existing.name === file.name && existing.size === file.size && existing.lastModified === file.lastModified);
      if (!duplicate) state.files.push(file);
    });
    renderFiles();
    if (rejected.length) setError(`Не добавлены файлы, которые не являются ZIP: ${rejected.slice(0, 3).join(', ')}${rejected.length > 3 ? ' и другие' : ''}.`);
    else setError('');
  }

  function showView(name) {
    els.uploadView.hidden = name !== 'upload';
    els.processingView.hidden = name !== 'processing';
    els.resultsView.hidden = name !== 'results';
  }

  function updateProgress(percent, label, title, description) {
    const safePercent = Math.max(0, Math.min(100, Math.round(percent)));
    els.progressFill.style.width = `${safePercent}%`;
    els.progressPercent.textContent = `${safePercent}%`;
    els.progressLabel.textContent = label;
    if (title) els.processingTitle.textContent = title;
    if (description) els.processingDescription.textContent = description;
  }

  function normaliseId(value) {
    if (value === undefined || value === null) return '';
    return String(value).replace(/^user/i, '').trim();
  }

  function getPersonalInfo(root) {
    const info = root && (root.personal_information || root.personalInfo || root.account || {});
    const id = info.user_id ?? info.id ?? info.userId ?? '';
    const first = info.first_name || info.firstName || '';
    const last = info.last_name || info.lastName || '';
    const full = [first, last].filter(Boolean).join(' ').trim();
    const names = [full, first, info.username, info.phone_number].filter(Boolean).map((x) => String(x).trim().toLocaleLowerCase('ru-RU'));
    return { id: normaliseId(id), names };
  }

  function isRecognisedExport(root) {
    if (!root || typeof root !== 'object') return false;
    if (Array.isArray(root.chats?.list)) return true;
    if (Array.isArray(root.messages) && (root.type === 'personal_chat' || root.type === 'private_chat')) return true;
    return false;
  }

  function textFromTelegram(value) {
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return String(value);
    if (Array.isArray(value)) return value.map(textFromTelegram).join('');
    if (value && typeof value === 'object') {
      if (typeof value.text === 'string' || Array.isArray(value.text)) return textFromTelegram(value.text);
      return '';
    }
    return '';
  }

  function getMessageDate(message) {
    // Telegram's date string preserves the exported wall-clock date; unix time is a fallback.
    if (message.date) {
      const parsed = new Date(message.date);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    if (message.date_unixtime !== undefined && message.date_unixtime !== null) {
      const unix = Number(message.date_unixtime);
      if (Number.isFinite(unix)) {
        const parsed = new Date(unix * 1000);
        if (!Number.isNaN(parsed.getTime())) return parsed;
      }
    }
    return null;
  }

  function isForwarded(message) {
    return Boolean(
      message.forwarded_from || message.forwarded_from_id || message.forwarded_from_name ||
      message.saved_from || message.fwd_from || message.forwarded_from_chat
    );
  }

  function classifyMedia(message) {
    const type = String(message.media_type || message.mediaType || '').toLocaleLowerCase('en');
    const mime = String(message.mime_type || message.mimeType || '').toLocaleLowerCase('en');
    const file = String(message.file || message.file_name || message.filename || '').toLocaleLowerCase('en');
    const ext = file.split('.').pop();

    if (type.includes('video_message') || type.includes('video_note') || message.video_message || message.video_note) return 'videoMessages';
    if (type.includes('voice_message') || type === 'voice' || message.voice_message || message.voice) return 'voice';
    if (type.includes('sticker') || message.sticker || message.sticker_emoji) return 'stickers';
    if (type.includes('animation') || type === 'gif' || mime === 'image/gif' || ext === 'gif') return 'gifs';
    if (type === 'photo' || message.photo || mime.startsWith('image/')) return 'photos';
    if (type === 'video' || type === 'video_file' || message.video || mime.startsWith('video/') || ['mp4', 'mov', 'mkv', 'webm'].includes(ext)) return 'videos';
    return null;
  }

  function getChatList(root) {
    if (Array.isArray(root.chats?.list)) return root.chats.list;
    if (Array.isArray(root.messages) && (root.type === 'personal_chat' || root.type === 'private_chat')) return [root];
    return [];
  }

  function makeChatKey(chat) {
    const id = chat.id ?? chat.peer_id ?? chat.user_id;
    if (id !== undefined && id !== null && String(id).trim() !== '') return `id:${String(id)}`;
    return `name:${String(chat.name || chat.title || 'unknown').trim().toLocaleLowerCase('ru-RU')}`;
  }

  function makeDedupKey(chatKey, message, date, messageText) {
    if (message.id !== undefined && message.id !== null) return `${chatKey}|id:${String(message.id)}`;
    const sender = message.from_id || message.from || '';
    const media = classifyMedia(message) || '';
    return `${chatKey}|fallback:${date ? date.toISOString() : ''}|${sender}|${media}|${messageText}`;
  }

  function getCandidateJsonFiles(zip) {
    const files = Object.values(zip.files).filter((entry) => !entry.dir && entry.name.toLowerCase().endsWith('.json'));
    const rank = (entry) => {
      const base = entry.name.split('/').pop().toLowerCase();
      if (base === 'result.json') return 0;
      if (base === 'export_result.json') return 1;
      return 2;
    };
    return files.sort((a, b) => rank(a) - rank(b));
  }

  async function readExportFromZip(file) {
    const zip = await JSZip.loadAsync(file, { checkCRC32: false });
    const candidates = getCandidateJsonFiles(zip);
    if (!candidates.length) throw new Error('В ZIP не найден JSON-файл экспорта.');

    const exports = [];
    const parseErrors = [];
    for (const entry of candidates) {
      try {
        const raw = await entry.async('string');
        const parsed = JSON.parse(raw);
        if (isRecognisedExport(parsed)) {
          exports.push({ root: parsed, path: entry.name });
          // result.json is the complete account export. Avoid parsing incidental JSON files beside it.
          if (entry.name.split('/').pop().toLowerCase() === 'result.json' || Array.isArray(parsed.chats?.list)) break;
        }
      } catch (error) {
        parseErrors.push(`${entry.name}: ${error.message}`);
      }
    }
    if (!exports.length) {
      const detail = parseErrors.length ? ` Ошибка чтения: ${parseErrors[0]}` : '';
      throw new Error(`Не найден подходящий Telegram JSON. Нужен экспорт Telegram Desktop в формате JSON.${detail}`);
    }
    return exports;
  }

  function collectMessages(exportRoots, aggregate, sourceLabel) {
    for (const { root, path } of exportRoots) {
      const identity = getPersonalInfo(root);
      if (identity.id) aggregate.ownerIds.add(identity.id);
      identity.names.forEach((name) => aggregate.ownerNames.add(name));

      const chats = getChatList(root);
      chats.forEach((chat) => {
        if (!chat || chat.type !== 'personal_chat') return;
        const chatKey = makeChatKey(chat);
        const chatName = String(chat.name || chat.title || 'Без имени').trim();
        if (!aggregate.chats.has(chatKey)) {
          aggregate.chats.set(chatKey, { key: chatKey, name: chatName, messageCount: 0 });
        }
        const messages = Array.isArray(chat.messages) ? chat.messages : [];
        messages.forEach((message) => {
          if (!message || typeof message !== 'object') return;
          if (message.type && message.type !== 'message') return;
          if (isForwarded(message)) return;
          const date = getMessageDate(message);
          if (!date || date.getFullYear() !== YEAR) return;

          const text = textFromTelegram(message.text);
          const dedupKey = makeDedupKey(chatKey, message, date, text);
          if (aggregate.seen.has(dedupKey)) {
            aggregate.duplicates += 1;
            return;
          }
          aggregate.seen.add(dedupKey);
          aggregate.messages.push({
            id: message.id ?? null,
            chatKey,
            chatName,
            chatPeerId: normaliseId(chat.id ?? chat.peer_id ?? chat.user_id),
            date,
            text,
            from: String(message.from || ''),
            fromId: String(message.from_id || ''),
            outgoingFlag: message.outgoing === true || message.is_outgoing === true,
            media: classifyMedia(message),
            source: sourceLabel,
            path
          });
          aggregate.chats.get(chatKey).messageCount += 1;
        });
      });
    }
  }

  function isOutgoing(message, ownerIds, ownerNames) {
    if (message.outgoingFlag) return true;
    const fromId = normaliseId(message.fromId);
    if (fromId && ownerIds.has(fromId)) return true;
    const from = message.from.trim().toLocaleLowerCase('ru-RU');
    if (from && ownerNames.has(from)) return true;

    // If Telegram omitted personal_information, a direct-chat peer ID can be used as a fallback.
    // In a one-to-one personal chat, a message from the peer carries the chat's user ID.
    if (ownerIds.size === 0 && ownerNames.size === 0 && fromId && message.chatPeerId) {
      return fromId !== message.chatPeerId;
    }
    return false;
  }

  function buildStatistics(aggregate) {
    const messages = aggregate.messages;
    const stats = {
      total: messages.length,
      sent: 0,
      received: 0,
      chars: 0,
      activeDays: new Set(),
      monthly: Array(12).fill(0),
      hours: Array(24).fill(0),
      weekdays: Array(7).fill(0),
      days: new Map(),
      words: new Map(),
      media: { photos: 0, videos: 0, voice: 0, stickers: 0, gifs: 0, videoMessages: 0 },
      longest: null,
      chats: Array.from(aggregate.chats.values()).filter((chat) => chat.messageCount > 0).sort((a, b) => b.messageCount - a.messageCount),
      duplicates: aggregate.duplicates,
      parsedFiles: aggregate.parsedFiles,
      failedFiles: aggregate.failedFiles
    };

    const wordRegex = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;
    messages.forEach((message) => {
      const d = message.date;
      const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const outgoing = isOutgoing(message, aggregate.ownerIds, aggregate.ownerNames);
      if (outgoing) stats.sent += 1; else stats.received += 1;
      stats.monthly[d.getMonth()] += 1;
      stats.hours[d.getHours()] += 1;
      stats.weekdays[d.getDay()] += 1;
      stats.activeDays.add(dayKey);
      stats.days.set(dayKey, (stats.days.get(dayKey) || 0) + 1);
      stats.chars += countCharacters(message.text);
      if (message.media && Object.hasOwn(stats.media, message.media)) stats.media[message.media] += 1;

      const words = message.text.toLocaleLowerCase('ru-RU').match(wordRegex) || [];
      words.forEach((word) => stats.words.set(word, (stats.words.get(word) || 0) + 1));

      const messageLength = countCharacters(message.text);
      if (message.text.trim() && (!stats.longest || messageLength > stats.longest.length)) {
        stats.longest = { length: messageLength, date: d, chatName: message.chatName };
      }
    });

    stats.activeDays = stats.activeDays.size;
    stats.topWords = Array.from(stats.words.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru')).slice(0, 19);
    stats.topChats = stats.chats.slice(0, 3);
    stats.busiestDay = Array.from(stats.days.entries()).sort((a, b) => b[1] - a[1])[0] || null;
    stats.bestMonth = stats.monthly.reduce((best, value, index) => value > stats.monthly[best] ? index : best, 0);
    stats.bestHour = stats.hours.indexOf(Math.max(...stats.hours));
    stats.bestWeekday = stats.weekdays.indexOf(Math.max(...stats.weekdays));
    stats.wordOfYear = stats.topWords[0] || null;
    stats.totalMedia = Object.values(stats.media).reduce((sum, value) => sum + value, 0);
    stats.daysWithCount = stats.days.size;
    stats.longestStreak = findLongestStreak(stats.days);
    return stats;
  }

  function findLongestStreak(days) {
    const sorted = Array.from(days.keys()).sort();
    if (!sorted.length) return 0;
    let best = 1;
    let current = 1;
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = new Date(`${sorted[i - 1]}T12:00:00`);
      const next = new Date(`${sorted[i]}T12:00:00`);
      const difference = Math.round((next - prev) / 86400000);
      if (difference === 1) current += 1;
      else current = 1;
      best = Math.max(best, current);
    }
    return best;
  }

  function countCharacters(value) {
    return Array.from(String(value || '')).length;
  }

  function formatNumber(value) {
    return Number(value || 0).toLocaleString('ru-RU');
  }

  function formatDate(date) {
    if (!date) return '—';
    return `${date.getDate()} ${MONTHS_FULL[date.getMonth()]} ${date.getFullYear()}`;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }

  function statCard(value, label) {
    return `<article class="stat-card"><strong class="stat-value">${escapeHtml(value)}</strong><span class="stat-label">${escapeHtml(label)}</span></article>`;
  }

  function renderResults(stats) {
    $('resultSummary').textContent = `В истории найдено ${formatNumber(stats.total)} сообщений за 2026 год в ${formatNumber(stats.chats.length)} личных диалогах.`;
    $('statsGrid').innerHTML = [
      statCard(formatNumber(stats.total), 'сообщений за 2026 год'),
      statCard(formatNumber(stats.sent), 'отправлено тобой'),
      statCard(formatNumber(stats.received), 'получено от собеседников'),
      statCard(formatNumber(stats.activeDays), 'дней с активностью'),
      statCard(formatNumber(stats.chats.length), 'личных диалогов'),
      statCard(formatNumber(stats.chars), 'символов в сообщениях'),
      statCard(formatNumber(stats.totalMedia), 'медиа-вложений выбранных типов'),
      statCard(formatNumber(stats.duplicates), 'дубликатов исключено')
    ].join('');

    const maxMonth = Math.max(1, ...stats.monthly);
    const bestMonthValue = Math.max(...stats.monthly);
    $('monthChart').innerHTML = stats.monthly.map((value, index) => {
      const height = value ? Math.max(4, (value / maxMonth) * 100) : 2;
      const isMax = value > 0 && value === bestMonthValue;
      return `<div class="month-column ${isMax ? 'is-max' : ''}" title="${MONTHS_FULL[index]}: ${formatNumber(value)} сообщений"><span class="month-count">${value ? formatNumber(value) : '·'}</span><div class="month-bar-wrap"><div class="month-bar" style="height:${height}%"></div></div><span class="month-label">${MONTHS[index]}</span></div>`;
    }).join('');

    $('topChats').innerHTML = stats.topChats.length ? stats.topChats.map((chat, index) =>
      `<li><span class="rank">${index + 1}</span><span class="top-name">${escapeHtml(chat.name)}</span><span class="top-count">${formatNumber(chat.messageCount)}</span></li>`
    ).join('') : '<li class="empty-row">Нет данных</li>';

    const totalBalance = stats.sent + stats.received;
    const sentPercent = totalBalance ? (stats.sent / totalBalance) * 100 : 0;
    $('balanceCard').innerHTML = `
      <div class="balance-row"><span>Отправлено</span><strong>${formatNumber(stats.sent)}</strong></div>
      <div class="balance-row"><span>Получено</span><strong>${formatNumber(stats.received)}</strong></div>
      <div class="balance-track"><div class="balance-sent" style="width:${sentPercent}%"></div><div class="balance-received" style="width:${100 - sentPercent}%"></div></div>
      <div class="balance-legend"><span><i class="legend-dot" style="background:var(--lime)"></i>Ты</span><span><i class="legend-dot" style="background:#777f70"></i>Собеседники</span></div>`;

    $('wordList').innerHTML = stats.topWords.length ? stats.topWords.map(([word, count]) =>
      `<li><span class="word">${escapeHtml(word)}</span><span class="word-count">${formatNumber(count)}</span></li>`
    ).join('') : '<li>Текстовых слов не найдено</li>';

    const mediaLabels = [
      ['Фотографии', stats.media.photos], ['Видео', stats.media.videos], ['Голосовые', stats.media.voice],
      ['Стикеры', stats.media.stickers], ['GIF', stats.media.gifs], ['Видеосообщения', stats.media.videoMessages]
    ];
    $('mediaList').innerHTML = mediaLabels.map(([label, count]) => `<div class="media-row"><span>${label}</span><strong>${formatNumber(count)}</strong></div>`).join('');

    const busiest = stats.busiestDay ? `${formatDate(new Date(`${stats.busiestDay[0]}T12:00:00`))}` : '—';
    const bestHourText = `${String(stats.bestHour).padStart(2, '0')}:00–${String((stats.bestHour + 1) % 24).padStart(2, '0')}:00`;
    const monthText = stats.monthly[stats.bestMonth] > 0 ? MONTHS_FULL[stats.bestMonth] : 'пока нет данных';
    const longestText = stats.longest ? `${formatNumber(stats.longest.length)} символов` : '—';
    const facts = [
      ['Самый загруженный день', busiest, stats.busiestDay ? `${formatNumber(stats.busiestDay[1])} сообщений` : 'Нет сообщений'],
      ['Пиковый час', bestHourText, `${formatNumber(stats.hours[stats.bestHour])} сообщений`],
      ['Самый активный месяц', monthText, `${formatNumber(stats.monthly[stats.bestMonth])} сообщений`],
      ['Самое длинное сообщение', longestText, stats.longest ? `${formatDate(stats.longest.date)} · ${stats.longest.chatName}` : 'Нет текстовых сообщений'],
      ['Серия активности', `${stats.longestStreak} ${plural(stats.longestStreak, 'день', 'дня', 'дней')}`, 'Подряд с сообщениями'],
      ['Самый активный день недели', WEEKDAYS[stats.bestWeekday], `${formatNumber(stats.weekdays[stats.bestWeekday])} сообщений`]
    ];
    $('highlights').innerHTML = facts.map(([label, value, note]) => `<article class="highlight-card"><span class="highlight-label">${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><p>${escapeHtml(note)}</p></article>`).join('');
  }

  function createAggregate() {
    return {
      ownerIds: new Set(), ownerNames: new Set(),
      chats: new Map(), seen: new Set(), messages: [], duplicates: 0,
      parsedFiles: [], failedFiles: []
    };
  }

  async function runAnalysis() {
    if (!state.files.length || state.analysisRunning) return;
    if (!window.JSZip) {
      setError('Не удалось загрузить библиотеку для чтения ZIP. Проверь подключение к интернету и обнови страницу.');
      return;
    }

    state.analysisRunning = true;
    state.cancelled = false;
    setError('');
    els.processingError.hidden = true;
    showView('processing');
    els.cancelButton.hidden = false;
    updateProgress(2, 'Подготовка', 'Разбираем твой архив', 'Проверяем ZIP-файлы и ищем историю сообщений.');

    const aggregate = createAggregate();
    const files = state.files.slice();
    try {
      for (let index = 0; index < files.length; index += 1) {
        if (state.cancelled) throw new Error('Анализ отменён.');
        const file = files[index];
        const startPercent = 6 + (index / files.length) * 64;
        updateProgress(startPercent, `Архив ${index + 1} из ${files.length}`, 'Читаем Telegram-экспорт', file.name);
        await new Promise((resolve) => setTimeout(resolve, 40));
        try {
          const roots = await readExportFromZip(file);
          if (state.cancelled) throw new Error('Анализ отменён.');
          collectMessages(roots, aggregate, file.name);
          aggregate.parsedFiles.push(file.name);
        } catch (error) {
          if (state.cancelled) throw error;
          aggregate.failedFiles.push({ name: file.name, error: error.message });
        }
        updateProgress(6 + ((index + 1) / files.length) * 64, 'Фильтруем историю', 'Оставляем только 2026 год', `Обработан архив: ${file.name}`);
      }

      if (!aggregate.parsedFiles.length) {
        const firstError = aggregate.failedFiles[0]?.error || 'Не удалось прочитать архивы.';
        throw new Error(firstError);
      }
      if (!aggregate.messages.length) {
        throw new Error('В загруженных архивах не найдено сообщений за 2026 год в личных диалогах. Проверь, что экспорт содержит личные чаты и выбран правильный год.');
      }

      updateProgress(78, 'Подсчёт статистики', 'Считаем твой год', 'Сообщения, слова, медиа, собеседники и рекорды.');
      await new Promise((resolve) => setTimeout(resolve, 80));
      const stats = buildStatistics(aggregate);
      updateProgress(96, 'Готово', 'Собираем результаты', 'Почти всё. Подготавливаем первую статистику.');
      await new Promise((resolve) => setTimeout(resolve, 180));
      state.result = stats;
      renderResults(stats);
      updateProgress(100, 'Завершено', 'Анализ завершён', 'Твой первый срез 2026 года готов.');
      state.analysisRunning = false;
      showView('results');
      if (aggregate.failedFiles.length) {
        const failed = aggregate.failedFiles.map((item) => item.name).join(', ');
        $('resultSummary').textContent += ` Не удалось прочитать: ${failed}.`;
      }
    } catch (error) {
      state.analysisRunning = false;
      showView('upload');
      if (error.message === 'Анализ отменён.') {
        setError('Анализ отменён. Можно изменить список архивов и попробовать снова.');
      } else {
        setError(error.message || 'Не удалось обработать архив. Попробуй ещё раз.');
      }
    }
  }

  els.chooseFiles.addEventListener('click', (event) => {
    event.stopPropagation();
    els.fileInput.click();
  });
  els.dropzone.addEventListener('click', (event) => {
    if (event.target.closest('button')) return;
    els.fileInput.click();
  });
  els.dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      els.fileInput.click();
    }
  });
  els.fileInput.addEventListener('change', (event) => {
    addFiles(event.target.files);
    event.target.value = '';
  });
  els.clearFiles.addEventListener('click', () => {
    state.files = [];
    renderFiles();
    setError('');
  });
  els.analyzeButton.addEventListener('click', runAnalysis);
  els.cancelButton.addEventListener('click', () => { state.cancelled = true; });
  els.backButton.addEventListener('click', () => {
    state.result = null;
    showView('upload');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  ['dragenter', 'dragover'].forEach((eventName) => els.dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    event.stopPropagation();
    els.dropzone.classList.add('is-dragging');
  }));
  ['dragleave', 'drop'].forEach((eventName) => els.dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    event.stopPropagation();
    els.dropzone.classList.remove('is-dragging');
  }));
  els.dropzone.addEventListener('drop', (event) => addFiles(event.dataTransfer?.files));

  renderFiles();
})();
