(() => {
  'use strict';

  const MAIN_YEAR = 2026;
  const AVAILABLE_YEARS = [2026, 2025, 2024, 2023, 2022];
  const MONTHS = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
  const MONTHS_FULL = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
  const $ = (id) => document.getElementById(id);

  const state = {
    files: [],
    cancelled: false,
    analysisRunning: false,
    result: null,
    currentSlide: 0,
    selectedYears: new Set([MAIN_YEAR])
  };

  const els = {
    uploadView: $('uploadView'), processingView: $('processingView'), resultsView: $('resultsView'),
    mainTopbar: $('mainTopbar'), mainFooter: $('mainFooter'),
    dropzone: $('dropzone'), fileInput: $('fileInput'), chooseFiles: $('chooseFiles'),
    filesSection: $('filesSection'), fileList: $('fileList'), fileCount: $('fileCount'),
    clearFiles: $('clearFiles'), analyzeButton: $('analyzeButton'), uploadError: $('uploadError'),
    yearOptions: $('yearOptions'), periodNoteTitle: $('periodNoteTitle'), periodNoteText: $('periodNoteText'),
    processingTitle: $('processingTitle'), processingDescription: $('processingDescription'),
    progressFill: $('progressFill'), progressLabel: $('progressLabel'), progressPercent: $('progressPercent'),
    cancelButton: $('cancelButton'), processingError: $('processingError')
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

  function getSelectedYears() {
    // Read the checked radio directly at analysis time. The DOM is the source of truth,
    // so a stale in-memory value can never silently fall back to 2026.
    const checked = document.querySelector('#yearOptions input[name="analysisYear"]:checked');
    const selected = Number(checked?.dataset.year || checked?.value);
    const year = AVAILABLE_YEARS.includes(selected) ? selected : MAIN_YEAR;
    state.selectedYears = new Set([year]);
    return [year];
  }

  function formatYearPeriod(years) {
    return String(Array.from(years || [MAIN_YEAR])[0] || MAIN_YEAR);
  }

  function updateYearSelection() {
    const year = getSelectedYears()[0];
    els.periodNoteTitle.textContent = `${year} год`;
    els.periodNoteText.textContent = `В статистику попадут только сообщения с 1 января по 31 декабря ${year} года. Все остальные годы будут исключены.`;
    const edition = document.getElementById('editionLabel');
    const footerYear = document.getElementById('footerYearLabel');
    if (edition) edition.textContent = `${year} EDITION`;
    if (footerYear) footerYear.textContent = String(year);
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
    els.mainTopbar.hidden = name === 'results';
    els.mainFooter.hidden = name === 'results';
    document.body.classList.toggle('deck-mode', name === 'results');
    document.querySelector('.app-shell').classList.toggle('deck-active', name === 'results');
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

  function getMessageYear(message, parsedDate) {
    // Prefer the year written in Telegram's exported date. Parsing a timestamp with
    // a timezone suffix can move a message across the New Year in the local timezone.
    if (typeof message.date === 'string') {
      const match = message.date.trim().match(/^(\d{4})[-/]/);
      if (match) return Number(match[1]);
    }
    return parsedDate ? parsedDate.getFullYear() : null;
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
          const messageYear = getMessageYear(message, date);
          if (!date || !aggregate.selectedYears.has(messageYear)) return;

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

  const STOP_WORDS = new Set((`
    а без более бы был была были было быть в во вам вас вами ваш ваша ваше ваши ведь весь вся всё все всего всем всеми всех всю вы где да даже для до его его же её ее ей ему меня меня если есть ещё же за здесь и из или им ими их к как ко когда кто ли либо мне мною мной мой моя мои моему моим моими моё мое моих мы на над нам нами наш наша наше наши не него негою нее неё ней нельзя нем нём нему нет ни них ним ними но о об обо он она они оно от по под при про раз с со сам сама сами само себе себя сейчас свой своя свои своё свое своих свою своего своему своим своими своём своем сквозь так такая такие также такой такому таким такими такого такую таком там те тебе тебя тем теми то тобой тобою тобою того тогда тоже той только том ты у уже хоть чего чем что чтобы чья чье чьи чью эта эти это этот этого этой этим этом этому этими этих эту тот та те тех тем тому том ту той того того кого какой какая какое какие какого какому каким какими каких какую каком кому кем ком которой которая которое которые которого которой которому которым которых которыми которую я
    ага будто зато ибо итак кабы коли мол неужели однако поскольку притом причём причем пусть пускай словно столько якобы
    am an and are as at be been but by can did do does for from had has have he her hers him his i if in into is it its me my no not of on or our ours she so than that the their theirs them then there these they this those to too up us was we were what when where which who why will with you your yours
    el la las los un una y de del en es por para con que como pero si su sus yo tu tú te me mi mis nos nosotros vosotros ellos ellas lo le les se ya no
  `).split(/\s+/).filter(Boolean));

  function letterCount(token) {
    return Array.from(String(token).matchAll(/\p{L}/gu)).length;
  }

  // Count meaningful words from 3 letters, but the visible Top 19 starts at 4 letters.
  function isMeaningfulWord(token) {
    return letterCount(token) >= 3 && !STOP_WORDS.has(token);
  }

  function extractMeaningfulWords(text) {
    const tokens = String(text || '').toLocaleLowerCase('ru-RU').match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || [];
    return tokens.filter(isMeaningfulWord);
  }

  function buildStatistics(aggregate) {
    const messages = aggregate.messages;
    const stats = {
      selectedYears: Array.from(aggregate.selectedYears).sort((a, b) => a - b),
      periodLabel: formatYearPeriod(Array.from(aggregate.selectedYears)),
      total: messages.length, sent: 0, received: 0, chars: 0,
      activeDays: new Set(), monthly: Array(12).fill(0), hours: Array(24).fill(0), weekdays: Array(7).fill(0),
      days: new Map(), words: new Map(), phrases: new Map(), meaningfulWordCount: 0,
      media: { photos: 0, videos: 0, voice: 0, stickers: 0, gifs: 0, videoMessages: 0 },
      longest: null,
      chats: Array.from(aggregate.chats.values()).filter((chat) => chat.messageCount > 0).sort((a, b) => b.messageCount - a.messageCount),
      duplicates: aggregate.duplicates, parsedFiles: aggregate.parsedFiles, failedFiles: aggregate.failedFiles
    };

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

      const words = extractMeaningfulWords(message.text);
      stats.meaningfulWordCount += words.length;
      words.forEach((word) => stats.words.set(word, (stats.words.get(word) || 0) + 1));
      const rawTokens = String(message.text || '').toLocaleLowerCase('ru-RU').match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || [];
      for (let i = 0; i < rawTokens.length; i += 1) {
        if (!isMeaningfulWord(rawTokens[i])) continue;
        for (let j = i + 1; j <= Math.min(i + 2, rawTokens.length - 1); j += 1) {
          if (!isMeaningfulWord(rawTokens[j]) || rawTokens[i] === rawTokens[j]) continue;
          const phrase = rawTokens.slice(i, j + 1).join(' ');
          stats.phrases.set(phrase, (stats.phrases.get(phrase) || 0) + 1);
        }
      }

      const messageLength = countCharacters(message.text);
      if (message.text.trim() && (!stats.longest || messageLength > stats.longest.length)) {
        stats.longest = { length: messageLength, date: d, chatName: message.chatName };
      }
    });

    stats.activeDays = stats.activeDays.size;
    const sortedWords = Array.from(stats.words.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'));
    const eligibleTopWords = sortedWords.filter(([word]) => letterCount(word) >= 4);
    stats.wordOfYear = eligibleTopWords[0] || null;
    // The dedicated Word of the Year slide gets rank #1; Top 19 shows the next 19 words.
    stats.topWords = eligibleTopWords.slice(stats.wordOfYear ? 1 : 0, (stats.wordOfYear ? 1 : 0) + 19);
    stats.topPhrases = Array.from(stats.phrases.entries()).filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru')).slice(0, 5);
    stats.topChats = stats.chats.slice(0, 3);
    stats.busiestDay = Array.from(stats.days.entries()).sort((a, b) => b[1] - a[1])[0] || null;
    stats.bestMonth = stats.monthly.reduce((best, value, index) => value > stats.monthly[best] ? index : best, 0);
    stats.bestHour = stats.hours.indexOf(Math.max(...stats.hours));
    stats.bestWeekday = stats.weekdays.indexOf(Math.max(...stats.weekdays));
    stats.totalMedia = Object.values(stats.media).reduce((sum, value) => sum + value, 0);
    stats.daysWithCount = stats.days.size;
    stats.longestStreak = findLongestStreak(stats.days);
    stats.longestGap = findLongestGap(stats.days);
    stats.uniqueWords = stats.words.size;
    stats.bestPeriod = [
      ['Ночь', stats.hours.slice(0, 6).reduce((a, b) => a + b, 0)],
      ['Утро', stats.hours.slice(6, 12).reduce((a, b) => a + b, 0)],
      ['День', stats.hours.slice(12, 18).reduce((a, b) => a + b, 0)],
      ['Вечер', stats.hours.slice(18, 24).reduce((a, b) => a + b, 0)]
    ].sort((a, b) => b[1] - a[1])[0];
    stats.topChatShare = stats.total && stats.topChats[0] ? Math.round(stats.topChats[0].messageCount / stats.total * 100) : 0;
    return stats;
  }

  function findLongestGap(days) {
    const sorted = Array.from(days.keys()).sort();
    let best = 0;
    for (let i = 1; i < sorted.length; i += 1) {
      const previous = new Date(`${sorted[i - 1]}T12:00:00`);
      const current = new Date(`${sorted[i]}T12:00:00`);
      const difference = Math.round((current - previous) / 86400000) - 1;
      best = Math.max(best, difference);
    }
    return best;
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

  function slideShell(number, tone, content, extraClass = '') {
    return `<section class="slide ${extraClass}" data-tone="${tone}" aria-label="Слайд ${number} из 13"><div class="slide-content">${content}</div><span class="slide-number">${String(number).padStart(2, '0')} / 13</span></section>`;
  }

  function makeFacts(stats) {
    const facts = [];
    if (stats.bestPeriod && stats.bestPeriod[1] > 0) facts.push(['ТВОЁ ВРЕМЯ', stats.bestPeriod[0], `${formatNumber(stats.bestPeriod[1])} сообщений · самый активный период суток`]);
    if (stats.topChats[0] && stats.total > 0) facts.push(['ГЛАВНЫЙ ДИАЛОГ', stats.topChats[0].name, `${stats.topChatShare}% всех сообщений пришлись на эту переписку`]);
    if (stats.longestStreak > 1) facts.push(['СЕРИЯ БЕЗ ПАУЗ', `${stats.longestStreak} дней`, 'Столько дней подряд была активность']);
    if (stats.uniqueWords > 0) facts.push(['СЛОВАРНЫЙ ЗАПАС', formatNumber(stats.uniqueWords), 'Разных содержательных слов найдено в сообщениях']);
    if (stats.topPhrases[0] && stats.topPhrases[0][1] > 1) facts.push(['ПОВТОРЯЮЩЕЕСЯ ВЫРАЖЕНИЕ', stats.topPhrases[0][0], `Это выражение встретилось ${formatNumber(stats.topPhrases[0][1])} раз`]);
    if (stats.longestGap >= 3) facts.push(['САМАЯ ДЛИННАЯ ПАУЗА', `${stats.longestGap} дней`, 'Между двумя днями с активностью']);
    const weekend = stats.weekdays[0] + stats.weekdays[6];
    const weekday = stats.weekdays.slice(1, 6).reduce((a, b) => a + b, 0);
    if (weekend + weekday > 0) facts.push(['ВЫХОДНЫЕ', `${Math.round(weekend / (weekend + weekday) * 100)}%`, 'Сообщений отправлено в субботу и воскресенье']);
    const bestMonthValue = Math.max(...stats.monthly);
    const nonZeroMonths = stats.monthly.filter((v) => v > 0).length;
    if (nonZeroMonths > 1 && bestMonthValue > 0) facts.push(['ПИК ГОДА', MONTHS_FULL[stats.bestMonth], `${formatNumber(bestMonthValue)} сообщений за месяц`]);
    return facts.slice(0, 4);
  }

  function renderResults(stats) {
    const maxMonth = Math.max(1, ...stats.monthly);
    const monthBars = stats.monthly.map((value, index) => {
      const height = value ? Math.max(3, value / maxMonth * 100) : 1;
      return `<div class="month-bar-item ${value > 0 && value === maxMonth ? 'is-best' : ''}"><span class="month-bar-value">${value ? formatNumber(value) : '·'}</span><div class="month-bar-bg"><div class="month-bar-fill" style="--height:${height}%"></div></div><span class="month-bar-label">${MONTHS[index]}</span></div>`;
    }).join('');
    const hourMax = Math.max(1, ...stats.hours);
    const hourBars = stats.hours.map((value) => `<span class="hour-bar" style="--height:${Math.max(3, value / hourMax * 100)}%" title="${formatNumber(value)} сообщений"></span>`).join('');
    const weekdayLabels = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    const weekdayMax = Math.max(1, ...stats.weekdays);
    const weekdayBars = stats.weekdays.map((value, index) => `<div class="weekday-row"><span>${weekdayLabels[index]}</span><div class="weekday-track"><span class="weekday-fill" style="--width:${value / weekdayMax * 100}%"></span></div><strong>${formatNumber(value)}</strong></div>`).join('');
    const metricsMarkup = [[formatNumber(stats.sent), 'отправлено тобой'], [formatNumber(stats.received), 'получено от собеседников'], [formatNumber(stats.activeDays), 'дней с активностью']].map(([value, label]) => `<div class="metric-tile"><strong>${escapeHtml(value)}</strong><span>${escapeHtml(label)}</span></div>`).join('');
    const top = [0, 1, 2].map((index) => stats.topChats[index] || { name: '—', messageCount: 0 });
    const podium = [1, 0, 2].map((rank) => {
      const chat = top[rank];
      const place = rank === 0 ? 'first' : rank === 1 ? 'second' : 'third';
      return `<article class="podium-person ${place}"><span class="podium-rank">${rank + 1}</span><strong class="podium-name">${escapeHtml(chat.name)}</strong><span class="podium-count">${formatNumber(chat.messageCount)} сообщений</span></article>`;
    }).join('');
    const totalBalance = stats.sent + stats.received;
    const sentPercent = totalBalance ? stats.sent / totalBalance * 100 : 50;
    const mediaLabels = [['Фотографии', stats.media.photos], ['Видео', stats.media.videos], ['Голосовые', stats.media.voice], ['Стикеры', stats.media.stickers], ['GIF', stats.media.gifs], ['Видеосообщения', stats.media.videoMessages]];
    const mediaMarkup = mediaLabels.map(([label, count]) => `<div class="media-tile"><strong>${formatNumber(count)}</strong><span>${label}</span></div>`).join('');
    const wordsMarkup = stats.topWords.map(([word, count], index) => `<span class="word-chip" style="--size:${Math.max(12, 26 - index * .65)}px;--delay:${Math.min(index * 48, 900)}ms"><strong>${escapeHtml(word)}</strong><small>${formatNumber(count)}</small></span>`).join('');
    const phrase = stats.topPhrases[0];
    const phraseMarkup = phrase ? `<div class="phrase-ribbon"><span>ЧАСТО ВСТРЕЧАЛОСЬ</span> ${escapeHtml(phrase[0])} <small>× ${formatNumber(phrase[1])}</small></div>` : '';
    const wordOfYear = stats.wordOfYear;
    const wordContext = wordOfYear ? `Встретилось ${formatNumber(wordOfYear[1])} раз среди содержательных слов твоих переписок.` : 'В сообщениях пока не нашлось достаточно текста для подсчёта.';
    const busiest = stats.busiestDay ? formatDate(new Date(`${stats.busiestDay[0]}T12:00:00`)) : 'Нет данных';
    const busiestCount = stats.busiestDay ? stats.busiestDay[1] : 0;
    const longestDate = stats.longest ? formatDate(stats.longest.date) : '—';
    const longestChat = stats.longest?.chatName || 'Личный диалог';
    const factCards = makeFacts(stats).map(([label, value, note]) => `<article class="fact-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><p>${escapeHtml(note)}</p></article>`).join('');
    const factMarkup = factCards || '<article class="fact-card"><span>ПОКА НЕДОСТАТОЧНО ДАННЫХ</span><strong>Год ещё впереди</strong><p>Новые сообщения добавят интересных наблюдений.</p></article>';

    const slides = [
      slideShell(1, 'lime', `<p class="slide-kicker">YOUR YEAR, IN MESSAGES</p><h1 class="slide-title">ТВОЙ TELEGRAM<br>ГОД.</h1><span class="cover-year">${escapeHtml(stats.periodLabel)}</span><span class="cover-period">ИТОГИ · ${escapeHtml(stats.periodLabel)}</span><div class="cover-stamp">${formatNumber(stats.total)} СООБЩЕНИЙ · ${formatNumber(stats.chats.length)} ДИАЛОГОВ</div><div class="slide-brand">by flaming</div>`),
      slideShell(2, 'violet', `<p class="slide-kicker">01 / THE BIG PICTURE</p><h2 class="slide-title">Цифры, которые<br>собрали <em>твою историю.</em></h2><div class="hero-number">${formatNumber(stats.total)}</div><p class="hero-caption">сообщений за период ${escapeHtml(stats.periodLabel)}</p><div class="metric-row">${metricsMarkup}</div>`),
      slideShell(3, 'orange', `<p class="slide-kicker">02 / MONTH BY MONTH</p><h2 class="slide-title">Как распределилась<br><em>активность.</em></h2><p class="slide-subtitle">${stats.monthly[stats.bestMonth] > 0 ? `Самый активный месяц — ${MONTHS_FULL[stats.bestMonth]}.` : 'Пока нет сообщений в выбранном периоде.'} Сумма по месяцам за ${escapeHtml(stats.periodLabel)}.</p><div class="month-bars">${monthBars}</div>`),
      slideShell(4, 'cyan', `<p class="slide-kicker">03 / YOUR RHYTHM</p><h2 class="slide-title">У переписок<br>есть <em>свой ритм.</em></h2><div class="rhythm-grid"><div><p class="rhythm-title">АКТИВНОСТЬ ПО ЧАСАМ</p><div class="hour-bars">${hourBars}</div><div class="hour-labels"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div><p class="rhythm-title" style="margin-top:13px">ПИК: ${String(stats.bestHour).padStart(2,'0')}:00–${String((stats.bestHour+1)%24).padStart(2,'0')}:00</p></div><div><p class="rhythm-title">ПО ДНЯМ НЕДЕЛИ</p><div class="weekday-bars">${weekdayBars}</div><p class="rhythm-title" style="margin-top:13px">ЧАЩЕ ВСЕГО: ${WEEKDAYS[stats.bestWeekday]}</p></div></div>`),
      slideShell(5, 'pink', `<p class="slide-kicker">04 / YOUR PEOPLE</p><h2 class="slide-title">Три диалога,<br>которые были <em>рядом.</em></h2><p class="slide-subtitle">Рейтинг по общему количеству сообщений в личных переписках.</p><div class="podium">${podium}</div>`),
      slideShell(6, 'blue', `<p class="slide-kicker">05 / MESSAGE BALANCE</p><h2 class="slide-title">Ты писал.<br>Тебе <em>отвечали.</em></h2><div class="balance-duo"><div class="balance-side"><strong>${formatNumber(stats.sent)}</strong><span>ТЫ ОТПРАВИЛ</span></div><div class="balance-side received"><strong>${formatNumber(stats.received)}</strong><span>ТЕБЕ ОТПРАВИЛИ</span></div></div><div class="balance-comparison" style="--sent:${sentPercent}%"><span></span><span></span></div>`),
      slideShell(7, 'lime', `<p class="slide-kicker">06 / YOUR VOCABULARY</p><h2 class="slide-title">Слова, по которым<br>узнаётся <em>твой период.</em></h2><p class="slide-subtitle">19 следующих по частоте содержательных слов от 4 букв. Слово года вынесено на отдельный экран.</p><div class="word-cloud">${wordsMarkup || '<span class="word-chip"><strong>Мало текста</strong></span>'}</div>${phraseMarkup}`),
      slideShell(8, 'dark', `<p class="slide-kicker">07 / THE WORD OF ${escapeHtml(stats.periodLabel)}</p><h2 class="slide-title">Если оставить<br>только <em>одно.</em></h2><div class="word-of-year">${escapeHtml(wordOfYear ? wordOfYear[0] : '—')}</div><p class="word-context">${escapeHtml(wordContext)}</p>`),
      slideShell(9, 'violet', `<p class="slide-kicker">08 / YOUR MEDIA</p><h2 class="slide-title">Не только<br><em>текст.</em></h2><p class="slide-subtitle">Медиа, которыми ты делился в личных диалогах. Они уже входят в общее количество сообщений.</p><div class="media-grid">${mediaMarkup}</div>`),
      slideShell(10, 'orange', `<p class="slide-kicker">09 / RECORD DAY</p><h2 class="slide-title">День, когда<br>Telegram не <em>замолкал.</em></h2><div class="record-date">${escapeHtml(busiest)}</div><div class="record-count"><strong>${formatNumber(busiestCount)}</strong><span>сообщений за день</span></div>`),
      slideShell(11, 'cyan', `<p class="slide-kicker">10 / THE LONGEST MESSAGE</p><h2 class="slide-title">Ты однажды<br>написал <em>очень много.</em></h2><div class="long-message-number">${formatNumber(stats.longest ? stats.longest.length : 0)}</div><p class="hero-caption">символов в самом длинном сообщении</p><div class="long-message-meta"><span>${escapeHtml(longestDate)}</span><span>${escapeHtml(longestChat)}</span><span>Текст не раскрывается</span></div>`),
      slideShell(12, 'pink', `<p class="slide-kicker">11 / UNEXPECTED DETAILS</p><h2 class="slide-title">Мелочи, которые<br>оказались <em>интересными.</em></h2><div class="fact-grid">${factMarkup}</div>`),
      slideShell(13, 'dark', `<p class="slide-kicker">YOUR TELEGRAM YEAR</p><h2 class="slide-title">Твой Telegram<br><em>${escapeHtml(stats.periodLabel)}.</em></h2><div class="final-summary"><div><div class="final-stat">${formatNumber(stats.total)}</div><p class="hero-caption">сообщений за ${escapeHtml(stats.periodLabel)}</p></div><div class="final-side"><div class="final-line"><span>СЛОВО ГОДА</span><strong>${escapeHtml(wordOfYear ? wordOfYear[0] : '—')}</strong></div><div class="final-line"><span>ГЛАВНЫЙ ДИАЛОГ</span><strong>${escapeHtml(stats.topChats[0]?.name || '—')}</strong></div><div class="final-line"><span>АКТИВНЫХ ДНЕЙ</span><strong>${formatNumber(stats.activeDays)}</strong></div></div></div><div class="slide-brand">by flaming</div>`)
    ];
    $('slidesTrack').innerHTML = slides.join('');
    $('slideDots').innerHTML = slides.map((_, index) => `<button class="slide-dot ${index === 0 ? 'active' : ''}" type="button" data-slide="${index}" aria-label="Перейти к слайду ${index + 1}"></button>`).join('');
    state.currentSlide = 0;
    activateSlide(0);
  }

  function activateSlide(index) {
    const count = $('slidesTrack').children.length;
    state.currentSlide = Math.max(0, Math.min(index, count - 1));
    $('slidesTrack').style.transform = `translateX(-${state.currentSlide * 100}%)`;
    $('slideCounter').textContent = `${String(state.currentSlide + 1).padStart(2,'0')} / ${String(count).padStart(2,'0')}`;
    $('deckProgress').style.width = `${(state.currentSlide + 1) / count * 100}%`;
    $('prevSlide').disabled = state.currentSlide === 0;
    $('nextSlide').disabled = state.currentSlide === count - 1;
    Array.from($('slideDots').children).forEach((dot, dotIndex) => dot.classList.toggle('active', dotIndex === state.currentSlide));
    Array.from($('slidesTrack').children).forEach((slide, slideIndex) => slide.classList.toggle('is-active', slideIndex === state.currentSlide));
  }

  async function saveCurrentSlide() {
    const button = $('saveSlideButton');
    const slideIndex = state.currentSlide;
    const slide = $('slidesTrack').children[slideIndex];
    if (!slide) return;
    if (!window.html2canvas) {
      alert('Не удалось загрузить модуль сохранения изображения. Проверь интернет и обнови страницу.');
      return;
    }

    button.disabled = true;
    const label = button.innerHTML;
    button.innerHTML = '<span>…</span><span>Готовим карточку</span>';

    try {
      await document.fonts.ready;
      const rect = slide.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));

      // html2canvas can mis-crop a child of the horizontally translated slides track.
      // Its onclone hook isolates the selected slide and forces all entrance/chart
      // animations to their completed visual state before rendering the PNG.
      const canvas = await window.html2canvas(slide, {
        scale: 2,
        backgroundColor: null,
        useCORS: true,
        logging: false,
        width,
        height,
        windowWidth: window.innerWidth,
        windowHeight: window.innerHeight,
        onclone: (clonedDocument, clonedSlide) => {
          const clonedTrack = clonedSlide.parentElement;
          if (clonedTrack) {
            Array.from(clonedTrack.children).forEach((child) => {
              if (child !== clonedSlide) child.remove();
            });
            clonedTrack.style.width = `${width}px`;
            clonedTrack.style.height = `${height}px`;
            clonedTrack.style.display = 'block';
            clonedTrack.style.transform = 'none';
            clonedTrack.style.transition = 'none';
          }

          clonedSlide.classList.add('is-active', 'capture-final');
          clonedSlide.style.width = `${width}px`;
          clonedSlide.style.minWidth = `${width}px`;
          clonedSlide.style.maxWidth = `${width}px`;
          clonedSlide.style.height = `${height}px`;
          clonedSlide.style.minHeight = '0';
          clonedSlide.style.maxHeight = `${height}px`;
          clonedSlide.style.transform = 'none';
          clonedSlide.style.animation = 'none';

          const captureStyle = clonedDocument.createElement('style');
          captureStyle.textContent = `
            .capture-final, .capture-final * { animation: none !important; transition: none !important; }
            .capture-final .slide-content > * { opacity: 1 !important; transform: none !important; }
            .capture-final .word-chip { opacity: 1 !important; transform: none !important; }
            .capture-final .month-bar-fill { transform: scaleY(1) !important; }
            .capture-final .hour-bar { transform: scaleY(1) !important; }
            .capture-final .weekday-fill { transform: scaleX(1) !important; }
          `;
          clonedDocument.head.appendChild(captureStyle);
        }
      });

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Не удалось сформировать PNG.')), 'image/png');
      });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = `telegram-wrapped-${state.result?.periodLabel || MAIN_YEAR}-${String(slideIndex + 1).padStart(2, '0')}.png`;
      link.href = objectUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
    } catch (error) {
      console.error(error);
      alert('Не получилось сохранить этот экран. Попробуй ещё раз.');
    } finally {
      button.disabled = false;
      button.innerHTML = label;
    }
  }

  function createAggregate(selectedYears) {
    return {
      selectedYears: new Set(selectedYears),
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

    const selectedYears = getSelectedYears();
    const selectedYear = selectedYears[0];
    const aggregate = createAggregate([selectedYear]);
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
        updateProgress(6 + ((index + 1) / files.length) * 64, 'Фильтруем историю', `Оставляем только ${selectedYear} год`, `Обработан архив: ${file.name}`);
      }

      if (!aggregate.parsedFiles.length) {
        const firstError = aggregate.failedFiles[0]?.error || 'Не удалось прочитать архивы.';
        throw new Error(firstError);
      }
      if (!aggregate.messages.length) {
        throw new Error(`В загруженных архивах не найдено сообщений за ${selectedYear} год в личных диалогах. Проверь, что экспорт содержит переписки за выбранный год.`);
      }

      updateProgress(78, 'Подсчёт статистики', `Считаем статистику за ${selectedYear} год`, 'Сообщения, слова, медиа, собеседники и рекорды.');
      await new Promise((resolve) => setTimeout(resolve, 80));
      const stats = buildStatistics(aggregate);
      updateProgress(96, 'Готово', 'Собираем результаты', 'Почти всё. Подготавливаем первую статистику.');
      await new Promise((resolve) => setTimeout(resolve, 180));
      state.result = stats;
      renderResults(stats);
      updateProgress(100, 'Завершено', 'Анализ завершён', `Статистика только за ${selectedYear} год готова.`);
      state.analysisRunning = false;
      showView('results');
      if (aggregate.failedFiles.length) {
        console.warn('Не удалось прочитать часть ZIP-файлов:', aggregate.failedFiles);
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

  els.yearOptions.addEventListener('change', (event) => {
    const radio = event.target.closest('input[type="radio"][data-year]');
    if (!radio) return;
    const year = Number(radio.dataset.year);
    if (!AVAILABLE_YEARS.includes(year)) return;
    state.selectedYears = new Set([year]);
    updateYearSelection();
  });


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

  $('restartButton').addEventListener('click', () => {
    state.result = null;
    state.files = [];
    els.fileInput.value = '';
    renderFiles();
    setError('');
    showView('upload');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  $('prevSlide').addEventListener('click', () => activateSlide(state.currentSlide - 1));
  $('nextSlide').addEventListener('click', () => activateSlide(state.currentSlide + 1));
  $('slideDots').addEventListener('click', (event) => {
    const dot = event.target.closest('[data-slide]');
    if (dot) activateSlide(Number(dot.dataset.slide));
  });
  $('saveSlideButton').addEventListener('click', saveCurrentSlide);
  document.addEventListener('keydown', (event) => {
    if ($('resultsView').hidden || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
    if (event.key === 'ArrowRight' || event.key === 'PageDown') activateSlide(state.currentSlide + 1);
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') activateSlide(state.currentSlide - 1);
    if (event.key === 'Home') activateSlide(0);
    if (event.key === 'End') activateSlide($('slidesTrack').children.length - 1);
  });
  let touchStartX = 0;
  let touchStartY = 0;
  $('slidesViewport').addEventListener('touchstart', (event) => {
    const touch = event.changedTouches[0];
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
  }, { passive: true });
  $('slidesViewport').addEventListener('touchend', (event) => {
    const touch = event.changedTouches[0];
    const dx = touch.clientX - touchStartX;
    const dy = touch.clientY - touchStartY;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.25) activateSlide(state.currentSlide + (dx < 0 ? 1 : -1));
  }, { passive: true });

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
  updateYearSelection();
})();
