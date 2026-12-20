import { changeHistory, historyRecordIndex, saveUniqueRecord, updateExistingRecord, dataError } from './app-data.js';
import { db, isOwner, requireOwner, observeOwner } from './app-auth.js';
import {
    collection,
    addDoc,
    doc,
    onSnapshot,
    query,
    where,
    getDocs
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const I = {
    ru: {
        app: "АССИСТЕНТ ПО УЧАСТКАМ",
        home: "Главная",
        territories: "Участки",
        publishers: "Возвещатели",
        connected: "Firebase подключен",
        addCity: "Город",
        editCity: "Изменить город",
        renameCity: "Изменить название",
        cityMap: "Изменить ссылку на карту",
        free: "Свободно",
        busy: "В обработке",
        overdue: "Просрочено",
        waiting: "Ожидание",
        map: "Карта",
        territory: "Участок",
        issue: "Выдать",
        ret: "Сдать",
        history: "История выдач",
        empty: "История пуста",
        issued: "Выдан",
        returned: "Сдан",
        inProgress: "В ОБРАБОТКЕ",
        due: "Срок сдачи (4 мес.):",
        lastReturn: "Последняя сдача:",
        again: "Можно выдать снова:",
        daysAgain: "До повторной выдачи:",
        days: "дн.",
        noMap: "Ссылка не добавлена",
        nobody: "Никому не выдан",
        russian: "Русскоговорящие:",
        addPublisher: "Добавить возвещателя",
        search: "Поиск по имени",
        choosePublisher: "Выберите возвещателя",
        inBase: "в базе",
        cancel: "Отмена",
        ok: "ОК",
        confirm: "Подтвердить",
        cantIssue: "Этот участок пока нельзя выдать. На счётчике должно остаться не больше 60 дней.",
        publisherExists: "Такой возвещатель уже есть в базе.",
        firstPublisher: "Сначала добавьте возвещателя в базу.",
        alreadyIssued: "Этот участок уже выдан.",
        anotherOpen: "У этого участка уже есть другая открытая выдача.",
        invalidDate: "Проверьте дату. Используйте формат ДД.ММ.ГГГГ.",
        returnBeforeIssue: "Дата сдачи не может быть раньше даты выдачи.",
        historyOverlap: "Периоды выдачи этого участка пересекаются. Проверьте даты выдачи и сдачи.",
        duplicateTerritory: "Участок с таким номером уже есть в этом городе.",
        gender: "Пол",
        male: "Мужчина",
        female: "Женщина",
        chooseGender: "Выберите пол возвещателя.",
        appError: "Ошибка приложения",
        conflict: "Эту запись уже изменили в другой вкладке. Откройте её заново и повторите действие.",
        saveError: "Не удалось сохранить изменения. Проверьте подключение к интернету и повторите действие. Если ошибка повторяется, проверьте доступ к базе."
    },
    fr: {
        app: "ASSISTANT DE TERRITOIRES",
        home: "Accueil",
        territories: "Territoires",
        publishers: "Proclamateurs",
        connected: "Firebase connecté",
        addCity: "Ville",
        editCity: "Modifier la ville",
        renameCity: "Modifier le nom",
        cityMap: "Modifier le lien de la carte",
        free: "Libres",
        busy: "Attribués",
        overdue: "En retard",
        waiting: "Attente",
        map: "Carte",
        territory: "Territoire",
        issue: "Attribuer",
        ret: "Rendre",
        history: "Historique",
        empty: "L'historique est vide",
        issued: "Attribué",
        returned: "Rendu",
        inProgress: "EN COURS",
        due: "Échéance (4 mois) :",
        lastReturn: "Dernier retour :",
        again: "Peut être attribué à nouveau :",
        daysAgain: "Avant la prochaine attribution :",
        days: "j.",
        noMap: "Aucun lien",
        nobody: "Non attribué",
        russian: "Russophones :",
        addPublisher: "Ajouter un proclamateur",
        search: "Recherche par nom",
        choosePublisher: "Choisir un proclamateur",
        inBase: "dans la base",
        cancel: "Annuler",
        ok: "OK",
        confirm: "Confirmer",
        cantIssue: "Ce territoire ne peut pas encore être attribué. Le compteur doit indiquer 60 jours ou moins.",
        publisherExists: "Ce proclamateur existe déjà.",
        firstPublisher: "Ajoutez d’abord un proclamateur dans la base.",
        alreadyIssued: "Ce territoire est déjà attribué.",
        anotherOpen: "Ce territoire a déjà une autre attribution en cours.",
        invalidDate: "Vérifiez la date. Utilisez le format JJ/MM/AAAA.",
        returnBeforeIssue: "La date de retour ne peut pas être antérieure à la date d’attribution.",
        historyOverlap: "Les périodes d’attribution de ce territoire se chevauchent. Vérifiez les dates.",
        duplicateTerritory: "Un territoire portant ce numéro existe déjà dans cette ville.",
        gender: "Sexe",
        male: "Homme",
        female: "Femme",
        chooseGender: "Sélectionnez le sexe du proclamateur.",
        appError: "Erreur de l’application",
        conflict: "Cette entrée a changé dans une autre fenêtre. Rouvrez-la et réessayez.",
        saveError: "Impossible d’enregistrer les modifications. Vérifiez votre connexion et réessayez. Si l’erreur persiste, vérifiez l’accès à la base."
    }
};

let lang = 'ru';
let view = 'home';
let cities = [];
let territories = [];
let publishers = [];
let activeCityId = null;
let unsubTerritories = null;
let unsubCities = null;
let unsubPublishers = null;
let sessionVersion = 0;
let midnightTimer = null;
let territorySubscriptionVersion = 0;
let territoriesReady = false;
let territorySig = '';
let publisherSig = '';
let historyTerritoryId = null;

const $ = id => document.getElementById(id);
const tr = key => I[lang][key] || key;

function dateStr(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
    const [year, month, day] = value.split('-').map(Number);
    const d = new Date(year, month - 1, day);
    d.setHours(0, 0, 0, 0);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
    return d;
}

function fmt(value) {
    if (!value) return '';
    if (!parseDate(value)) return value;
    const [year, month, day] = value.split('-');
    return lang === 'fr' ? `${day}/${month}/${year}` : `${day}.${month}.${year}`;
}

function inputDate(value) {
    if (!value?.trim()) return null;
    const raw = value.trim();

    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        return parseDate(raw) ? raw : null;
    }

    const separator = raw.includes('/') ? '/' : raw.includes('.') ? '.' : null;
    if (!separator) return null;

    const parts = raw.split(separator);
    if (parts.length !== 3) return null;

    const iso = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    return parseDate(iso) ? iso : null;
}

function addCalendarYears(value, years = 1) {
    const source = parseDate(value);
    if (!source) return null;
    const targetYear = source.getFullYear() + years;
    const targetMonth = source.getMonth();
    const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
    const target = new Date(targetYear, targetMonth, Math.min(source.getDate(), lastDay));
    target.setHours(0, 0, 0, 0);
    return target;
}

function addCalendarMonths(value, months) {
    const source = parseDate(value);
    if (!source) return null;
    const first = new Date(source.getFullYear(), source.getMonth() + months, 1);
    const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const target = new Date(first.getFullYear(), first.getMonth(), Math.min(source.getDate(), lastDay));
    target.setHours(0, 0, 0, 0);
    return target;
}

// The existing card countdown ends 90 days before the anniversary.
// Allow issue as soon as that countdown reaches 60, inclusive.
function firstIssueDate(value, advanceDays = 60) {
    const anniversary = addCalendarYears(value, 1);
    if (!anniversary) return null;
    anniversary.setDate(anniversary.getDate() - 90 - advanceDays);
    return anniversary;
}

function localDate(d) {
    return d ? dateStr(d) : '';
}

function dayNumber(d) {
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

function daysBetween(from, to) {
    return dayNumber(to) - dayNumber(from);
}

function latestCompleted(t) {
    const completed = historyOf(t).filter(h => parseDate(h?.returnedAt));
    return completed.reduce(
        (best, h) => !best || parseDate(h.returnedAt) > parseDate(best.returnedAt) ? h : best,
        null
    );
}

function historyOf(territory) {
    return Array.isArray(territory?.history) ? territory.history : [];
}

function activeHistory(t) {
    const history = Array.isArray(t?.history) ? t.history : [];
    for (let i = history.length - 1; i >= 0; i--) {
        const record = history[i];
        if (record && !record.returnedAt) return { record, index: i };
    }
    return null;
}

function canIssue(t) {
    if (activeHistory(t)) return false;
    const completed = latestCompleted(t);
    const availableDate = completed && firstIssueDate(completed.returnedAt);
    if (!availableDate) return true;
    return parseDate(dateStr()) >= availableDate;
}

function waitDays(t) {
    const completed = latestCompleted(t);
    const availableDate = completed && firstIssueDate(completed.returnedAt, 0);
    if (!availableDate) return 0;
    return Math.max(0, daysBetween(parseDate(dateStr()), availableDate));
}

function norm(value) {
    return (value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
}

function setDbError(error) {
    console.error(error);
    const status = $('db-status');
    if (status) {
        status.innerHTML = `<span class="w-2 h-2 rounded-full bg-rose-500"></span>${tr('appError')}`;
    }
}

function territoryNumberExists(number, excludeId = null) {
    const key = norm(number);
    return territories.some(t => t.id !== excludeId && norm(t.number) === key);
}

function setTerritoriesReady(ready) {
    territoriesReady = ready;
    const button = document.querySelector('button[onclick="addTerritory()"]');
    if (button) button.disabled = !ready;
}

function applyText() {
    document.documentElement.lang = lang;
    setText('app-title', tr('app'));
    setText('nav-home-label', tr('home'));
    setText('nav-territories-label', tr('territories'));
    setText('nav-publishers-label', tr('publishers'));
    setText('btn-add-city-label', tr('addCity'));
    setText('btn-edit-city-label', tr('editCity'));
    setText('stat-free-label', tr('free'));
    setText('stat-busy-label', tr('busy'));
    setText('stat-overdue-label', tr('overdue'));
    setText('stat-waiting-label', tr('waiting'));
    setText('map-label', tr('map'));
    setText('add-territory-label', tr('territory'));
    setText('publishers-title', tr('publishers'));
    setText('publisher-add-label', tr('addPublisher'));
    setText('pub-base-label', tr('inBase'));

    if ($('publishers-search')) $('publishers-search').placeholder = tr('search');
    if ($('publisher-picker-title')) $('publisher-picker-title').textContent = tr('choosePublisher');
    if ($('publisher-picker-search')) $('publisher-picker-search').placeholder = tr('search');

    if (view === 'territories') renderTerritories();
    if (view === 'publishers') renderPublishers();
}

window.toggleLanguage = () => {
    lang = lang === 'ru' ? 'fr' : 'ru';
    $('lang-slider')?.classList.toggle('translate-x-[calc(100%+4px)]', lang === 'fr');
    $('lang-slider')?.classList.toggle('bg-rose-500', lang === 'fr');
    $('lang-slider')?.classList.toggle('bg-emerald-500', lang === 'ru');
    applyText();
};

function setView(nextView) {
    view = nextView;
    ['home', 'territories', 'publishers'].forEach(name => {
        $(`${name}-page`)?.classList.toggle('hidden', name !== nextView);
        $(`nav-${name}`)?.classList.toggle('nav-active', name === nextView);
    });

    if (nextView !== 'territories' && unsubTerritories) {
        territorySubscriptionVersion++;
        setTerritoriesReady(false);
        unsubTerritories();
        unsubTerritories = null;
    }

    if (innerWidth < 1024) $('sidebar')?.classList.remove('mobile-open');
}

window.showHomePage = () => setView('home');
window.showPublishersPage = () => {
    setView('publishers');
    renderPublishers();
};
window.toggleMobileSidebar = () => $('sidebar')?.classList.toggle('mobile-open');
window.toggleTerritoriesMenu = () => {
    $('cities-container')?.classList.toggle('hidden');
    $('territory-chevron')?.classList.toggle('rotate-180');
};

window.showTerritoryCity = id => {
    if (!isOwner()) return;
    if (!cities.some(c => c.id === id)) return;
    activeCityId = id;
    setView('territories');
    $('cities-container')?.classList.remove('hidden');
    $('territory-chevron')?.classList.add('rotate-180');
    $('city-controls')?.classList.remove('hidden');
    $('city-controls')?.classList.add('flex');
    setText('active-city-title', cities.find(c => c.id === id)?.name || '');
    renderCities();
    updateMap();
    territorySig = '';
    subscribeTerritories();
};

let dialogResolve = null;
function dialog(title, fields) {
    return new Promise(resolve => {
        dialogResolve = resolve;
        setText('dialog-title', title);
        $('dialog-fields').innerHTML = '';

        fields.forEach((field, index) => {
            const wrapper = document.createElement('label');
            wrapper.className = 'block space-y-1';

            const label = document.createElement('span');
            label.className = 'text-[10px] uppercase text-slate-400 font-bold';
            label.textContent = field.label;

            const input = document.createElement(field.type === 'select' ? 'select' : 'input');
            input.id = `dlg-${index}`;
            input.className = 'w-full h-10 bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs focus:outline-none focus:border-indigo-500';
            if (field.type === 'select') {
                (field.options || []).forEach(option => {
                    const item = document.createElement('option');
                    item.value = option.value;
                    item.textContent = option.label;
                    input.append(item);
                });
            } else {
                input.placeholder = field.placeholder || '';
            }
            input.value = field.value || '';

            wrapper.append(label, input);
            $('dialog-fields').append(wrapper);
        });

        $('dialog-modal').classList.remove('hidden');
        $('dialog-modal').classList.add('flex');
        $('dlg-0')?.focus();
    });
}

window.requestAppFields = dialog;

window.closeDialog = ok => {
    const resolve = dialogResolve;
    dialogResolve = null;
    $('dialog-modal').classList.add('hidden');
    $('dialog-modal').classList.remove('flex');
    resolve?.(ok ? [...$('dialog-fields').querySelectorAll('input, select, textarea')].map(x => x.value) : null);
};

let confirmResolve = null;
function confirmBox(text) {
    return new Promise(resolve => {
        confirmResolve = resolve;
        setText('confirm-text', text);
        $('confirm-modal').classList.remove('hidden');
        $('confirm-modal').classList.add('flex');
    });
}

window.closeConfirm = ok => {
    const resolve = confirmResolve;
    confirmResolve = null;
    $('confirm-modal').classList.add('hidden');
    $('confirm-modal').classList.remove('flex');
    resolve?.(ok);
};

function renderCities() {
    const container = $('cities-container');
    if (!container) return;
    container.innerHTML = '';

    [...cities]
        .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
        .forEach(city => {
            const button = document.createElement('button');
            button.textContent = city.name;
            button.onclick = () => showTerritoryCity(city.id);
            button.className = `w-full text-left px-3 py-2 rounded-xl text-xs ${
                view === 'territories' && activeCityId === city.id
                    ? 'font-bold bg-indigo-600 text-white'
                    : 'font-semibold text-slate-400 hover:bg-slate-800 hover:text-white'
            }`;
            container.append(button);
        });
}

function updateMap() {
    const city = cities.find(c => c.id === activeCityId);
    const link = $('map-link');
    if (!link) return;

    if (city?.mapUrl && city.mapUrl !== '#') {
        link.href = city.mapUrl;
        link.classList.remove('hidden');
        link.classList.add('flex');
    } else {
        link.classList.add('hidden');
        link.classList.remove('flex');
    }
}

window.addCity = async () => {
    const values = await dialog(tr('addCity'), [
        { label: lang === 'fr' ? 'Nom de la ville' : 'Название города' },
        { label: tr('map'), placeholder: 'https://www.google.com/maps/d/...' }
    ]);
    if (!values?.[0]?.trim()) return;

    await addDoc(collection(db, 'cities'), {
        name: values[0].trim(),
        mapUrl: values[1]?.trim() || ''
    });
};

window.editCityMenu = () => $('city-menu')?.classList.toggle('hidden');
document.addEventListener('click', event => {
    if (!event.target.closest('#city-menu-wrap')) $('city-menu')?.classList.add('hidden');
});

window.renameCity = async () => {
    const city = cities.find(c => c.id === activeCityId);
    if (!city) return;
    const values = await dialog(tr('renameCity'), [{ label: tr('renameCity'), value: city.name }]);
    if (values?.[0]?.trim()) {
        await updateExistingRecord('cities', city.id, { name: values[0].trim() }, { name: city.name });
    }
};

window.editCityMap = async () => {
    const city = cities.find(c => c.id === activeCityId);
    if (!city) return;
    const values = await dialog(tr('cityMap'), [{ label: tr('map'), value: city.mapUrl || '' }]);
    if (values) {
        await updateExistingRecord('cities', city.id, { mapUrl: values[0].trim() }, { mapUrl: city.mapUrl || '' });
    }
};

window.addTerritory = async () => {
    if (!activeCityId || !territoriesReady) return;
    const cityId = activeCityId;
    const values = await dialog(tr('territory'), [
        { label: lang === 'fr' ? 'Numéro' : 'Номер участка' },
        { label: tr('map'), placeholder: 'https://...' }
    ]);

    const number = values?.[0]?.trim();
    if (!number || cityId !== activeCityId || !territoriesReady) return;
    if (territoryNumberExists(number)) {
        alert(tr('duplicateTerritory'));
        return;
    }

    await saveUniqueRecord('territories', {
        cityId,
        number,
        mapUrl: values[1]?.trim() || '',
        russianSpeakers: 0,
        history: []
    });
};

function subscribeTerritories() {
    const version = ++territorySubscriptionVersion;
    if (unsubTerritories) unsubTerritories();
    unsubTerritories = null;
    setTerritoriesReady(false);
    territories = [];
    territorySig = '';
    window.closeHistory();
    renderTerritories();
    if (!activeCityId) return;

    const q = query(collection(db, 'territories'), where('cityId', '==', activeCityId));
    unsubTerritories = onSnapshot(
        q,
        snapshot => {
            if (version !== territorySubscriptionVersion || !isOwner()) return;
            const next = snapshot.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .sort((a, b) => parseInt(a.number) - parseInt(b.number) || (a.number || '').localeCompare(b.number || ''));

            const signature = JSON.stringify(next);
            setTerritoriesReady(true);
            if (signature === territorySig) return;
            const oldHistory = territories.find(t => t.id === historyTerritoryId);
            const newHistory = next.find(t => t.id === historyTerritoryId);
            territorySig = signature;
            territories = next;

            if (view === 'territories') renderTerritories();
            if (historyTerritoryId && JSON.stringify(oldHistory) !== JSON.stringify(newHistory)) {
                if (newHistory) showHistory(historyTerritoryId);
                else window.closeHistory();
            }
        },
        error => {
            if (version !== territorySubscriptionVersion) return;
            setTerritoriesReady(false);
            territories = [];
            territorySig = '';
            window.closeHistory();
            renderTerritories();
            setDbError(error);
        }
    );
}

function esc(value) {
    const div = document.createElement('div');
    div.textContent = value ?? '';
    return div.innerHTML;
}

function attr(value) {
    return esc(value).replace(/"/g, '&quot;');
}

const cardSignatures = new WeakMap();

function renderTerritories() {
    let free = 0;
    let busy = 0;
    let overdue = 0;
    let waiting = 0;

    const grid = $('grid');
    if (!grid) return;
    const existing = new Map([...grid.children].map(card => [card.dataset.territoryId, card]));

    territories.forEach((t, index) => {
        const active = activeHistory(t);
        const current = active?.record || null;
        const isBusy = !!active;
        const lastDone = latestCompleted(t);
        const isWaiting = !isBusy && !!lastDone && !canIssue(t);

        let days = 0;
        let isOverdue = false;
        let due = '-';

        if (isBusy && parseDate(current.issuedAt)) {
            const start = parseDate(current.issuedAt);
            const today = parseDate(dateStr());
            const dueDate = addCalendarMonths(current.issuedAt, 4);
            days = Math.max(0, daysBetween(start, today));
            isOverdue = !!dueDate && today > dueDate;
            due = dueDate ? fmt(localDate(dueDate)) : '-';
        }

        if (isBusy) {
            if (isOverdue) overdue++;
            else busy++;
        } else if (isWaiting) {
            waiting++;
        } else {
            free++;
        }

        const signature = JSON.stringify([lang, dateStr(), t]);
        const previous = existing.get(t.id);
        existing.delete(t.id);
        if (previous && cardSignatures.get(previous) === signature) {
            if (grid.children[index] !== previous) grid.insertBefore(previous, grid.children[index] || null);
            return;
        }

        let cls = 'bg-emerald-900/40 border-emerald-500/60';
        let badge = '';

        if (isBusy && !isOverdue) {
            cls = 'bg-blue-900/40 border-blue-500/60';
            badge = `<span class="badge bg-blue-950 text-blue-300 border-blue-500/30">${tr('busy')} (${days} ${tr('days')})</span>`;
        }

        if (isOverdue) {
            cls = 'bg-rose-900/40 border-rose-500/70';
            badge = `<span class="badge bg-rose-950 text-rose-300 border-rose-500/30">${tr('overdue')} (${days} ${tr('days')})</span>`;
        }

        if (isWaiting) {
            cls = 'bg-amber-900/40 border-amber-500/70';
        }

        let info;
        if (isBusy) {
            info = `<p><i class="fa-solid fa-user mr-1"></i><b>${esc(current.publisher)}</b></p>
                    <p class="text-[11px] text-slate-300">${tr('due')} <b>${due}</b></p>`;
        } else if (isWaiting) {
            info = `<p class="text-[11px] text-amber-100/80">${tr('lastReturn')} <b>${fmt(lastDone.returnedAt)}</b></p>
                    <p class="text-[11px] text-amber-100/80">${tr('again')} <b>${fmt(localDate(firstIssueDate(lastDone.returnedAt)))}</b></p>
                    <p class="text-[11px] text-amber-300">${tr('daysAgain')} <b class="text-white">${waitDays(t)}</b> ${tr('days')}</p>`;
        } else {
            info = `<p class="italic text-slate-300/70">${tr('nobody')}</p>`;
        }

        const action = isBusy
            ? `<button onclick="returnTerritory('${t.id}')" class="action-btn">${tr('ret')}</button>`
            : isWaiting
                ? `<button disabled class="action-btn opacity-45 cursor-not-allowed"><i class="fa-solid fa-lock mr-1"></i>${tr('issue')}</button>`
                : `<button onclick="issueTerritory('${t.id}')" class="h-8 px-3.5 bg-white text-slate-950 rounded-xl text-xs font-bold">${tr('issue')}</button>`;

        const card = document.createElement('article');
        card.dataset.territoryId = t.id;
        card.className = `border ${cls} rounded-3xl p-4 space-y-4 shadow-xl`;
        card.innerHTML = `
            <div class="flex justify-between gap-2">
                <div>
                    <span class="text-[10px] text-slate-400 uppercase font-bold">${tr('territory')}</span>
                    <h3 class="text-xl font-extrabold">№ ${esc(t.number)}</h3>
                </div>
                ${badge}
            </div>
            <div class="space-y-2 text-xs">
                ${info}
                <p title="${tr('russian')}"><i class="fa-solid fa-user-group text-sky-400 mr-1"></i><b>${t.russianSpeakers || 0}</b></p>
                <div>
                    ${t.mapUrl
                        ? `<a href="${attr(t.mapUrl)}" target="_blank" class="mini-btn"><i class="fa-solid fa-map mr-1"></i>${tr('map')}</a>`
                        : `<span class="text-[10px] text-slate-400 italic">${tr('noMap')}</span>`}
                </div>
            </div>
            <div class="pt-3 border-t border-white/10 flex justify-between">
                <div class="flex gap-1">
                    <button onclick="editTerritory('${t.id}')" class="square-btn"><i class="fa-solid fa-pen"></i></button>
                    <button onclick="showHistory('${t.id}')" class="square-btn"><i class="fa-solid fa-clock-rotate-left"></i></button>
                </div>
                ${action}
            </div>`;

        cardSignatures.set(card, signature);
        if (previous) previous.replaceWith(card);
        if (grid.children[index] !== card) grid.insertBefore(card, grid.children[index] || null);
    });
    existing.forEach(card => card.remove());

    setText('st-free', free);
    setText('st-busy', busy);
    setText('st-overdue', overdue);
    setText('st-waiting', waiting);
}

window.editTerritory = async id => {
    const t = territories.find(x => x.id === id);
    if (!t) return;

    const values = await dialog(`${tr('territory')} №${t.number}`, [
        { label: lang === 'fr' ? 'Numéro' : 'Номер', value: t.number },
        { label: tr('map'), value: t.mapUrl || '' },
        { label: tr('russian'), value: String(t.russianSpeakers || 0) }
    ]);
    if (!values) return;

    const number = values[0].trim() || t.number;
    if (territoryNumberExists(number, id)) {
        alert(tr('duplicateTerritory'));
        return;
    }

    await saveUniqueRecord('territories', {
        cityId: t.cityId,
        number,
        mapUrl: values[1].trim(),
        russianSpeakers: Math.max(0, parseInt(values[2]) || 0)
    }, t);
};

window.issueTerritory = async id => {
    const t = territories.find(x => x.id === id);
    if (!t) return;

    if (activeHistory(t)) {
        alert(tr('alreadyIssued'));
        return;
    }

    if (!canIssue(t)) {
        const completed = latestCompleted(t);
        alert(`${tr('cantIssue')}\n\n${tr('lastReturn')} ${fmt(completed.returnedAt)}\n${tr('again')} ${fmt(localDate(firstIssueDate(completed.returnedAt)))}`);
        return;
    }

    if (!publishers.length) {
        alert(tr('firstPublisher'));
        showPublishersPage();
        return;
    }

    const publisher = await pickPublisher();
    if (!publisher) return;

    await changeHistory(id, async (history, current, transaction) => {
        if (activeHistory({ history })) throw dataError('alreadyIssued');
        if (!canIssue({ history })) throw dataError('cantIssue');
        const latestPublisher = await transaction.get(doc(db, 'publishers', publisher.id));
        if (!latestPublisher.exists()) throw dataError('conflict');
        history.push({
            publisherId: publisher.id,
            publisher: latestPublisher.data().fullName,
            issuedAt: dateStr(),
            returnedAt: null
        });
    });
};

window.returnTerritory = async id => {
    const t = territories.find(x => x.id === id);
    const active = activeHistory(t);
    if (!t || !active) return;

    const today = parseDate(dateStr());
    const issued = parseDate(active.record.issuedAt);
    if (!issued) {
        alert(tr('invalidDate'));
        return;
    }
    if (today < issued) {
        alert(tr('returnBeforeIssue'));
        return;
    }

    await changeHistory(id, history => {
        const index = historyRecordIndex(history, active.record);
        history[index] = { ...history[index], returnedAt: dateStr() };
    });
};

window.showHistory = id => {
    historyTerritoryId = id;
    const t = territories.find(x => x.id === id);
    if (!t) return;

    setText('history-title', `${tr('history')} №${t.number}`);
    $('history-list').innerHTML = '';

    const history = historyOf(t);
    if (!history.length) {
        $('history-list').innerHTML = `<p class="text-xs text-slate-400 italic">${tr('empty')}</p>`;
    }

    history.forEach((h, i) => {
        const row = document.createElement('div');
        row.className = 'bg-slate-950 border border-slate-800 rounded-2xl p-3 flex justify-between gap-2';
        row.innerHTML = `
            <div>
                <b>#${i + 1} ${esc(h.publisher)}</b>
                <p class="text-[11px] text-slate-400">${tr('issued')}: ${fmt(h.issuedAt)} | ${tr('returned')}: ${h.returnedAt ? fmt(h.returnedAt) : tr('inProgress')}</p>
            </div>
            <div class="flex gap-1">
                <button onclick="editHistory(${i})" class="square-btn"><i class="fa-solid fa-pen"></i></button>
                <button onclick="deleteHistory(${i})" class="square-btn text-rose-400"><i class="fa-solid fa-trash"></i></button>
            </div>`;
        $('history-list').append(row);
    });

    $('history-modal').classList.remove('hidden');
    $('history-modal').classList.add('flex');
};

window.closeHistory = () => {
    historyTerritoryId = null;
    $('history-modal').classList.add('hidden');
    $('history-modal').classList.remove('flex');
};

window.editHistory = async i => {
    const t = territories.find(x => x.id === historyTerritoryId);
    const h = historyOf(t)[i];
    if (!h) return;

    const values = await dialog(`${tr('history')} #${i + 1}`, [
        { label: tr('publishers'), value: h.publisher },
        { label: tr('issued'), value: fmt(h.issuedAt) },
        { label: tr('returned'), value: fmt(h.returnedAt) }
    ]);
    if (!values) return;

    const publisherName = values[0].trim() || h.publisher;
    const selectedPublisher = publishers.find(item => norm(item.fullName) === norm(publisherName));
    const issuedAt = inputDate(values[1]);
    const returnedRaw = values[2].trim();
    const returnedAt = returnedRaw ? inputDate(returnedRaw) : null;

    if (!issuedAt || (returnedRaw && !returnedAt)) {
        alert(tr('invalidDate'));
        return;
    }

    if (returnedAt && parseDate(returnedAt) < parseDate(issuedAt)) {
        alert(tr('returnBeforeIssue'));
        return;
    }

    await changeHistory(t.id, async (history, current, transaction) => {
        const index = historyRecordIndex(history, h);
        if (!returnedAt && history.some((record, other) => other !== index && !record.returnedAt)) {
            throw dataError('anotherOpen');
        }
        let savedPublisherName = publisherName;
        let savedPublisherId = norm(publisherName) === norm(h.publisher) ? (h.publisherId || null) : null;
        if (selectedPublisher) {
            const latestPublisher = await transaction.get(doc(db, 'publishers', selectedPublisher.id));
            if (!latestPublisher.exists() || norm(latestPublisher.data().fullName) !== norm(publisherName)) {
                throw dataError('conflict');
            }
            savedPublisherName = latestPublisher.data().fullName;
            savedPublisherId = selectedPublisher.id;
        }
        history[index] = {
            ...history[index],
            publisherId: savedPublisherId,
            publisher: savedPublisherName,
            issuedAt,
            returnedAt
        };
    });
};

window.deleteHistory = async i => {
    const t = territories.find(x => x.id === historyTerritoryId);
    const selected = historyOf(t)[i];
    if (!selected) return;

    if (!await confirmBox(`${lang === 'fr' ? 'Supprimer' : 'Удалить'} #${i + 1} (${selected.publisher})?`)) return;

    await changeHistory(t.id, history => {
        history.splice(historyRecordIndex(history, selected), 1);
    });
};

function subscribePublishers() {
    const version = sessionVersion;
    unsubPublishers = onSnapshot(
        collection(db, 'publishers'),
        snapshot => {
            if (version !== sessionVersion || !isOwner()) return;
            const next = snapshot.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''));

            const signature = JSON.stringify(next);
            if (signature === publisherSig) return;
            publisherSig = signature;
            publishers = next;

            if (view === 'publishers') renderPublishers();
            if (!$('publisher-picker-modal').classList.contains('hidden')) renderPicker();
        },
        error => { if (version === sessionVersion && isOwner()) setDbError(error); }
    );
}

function renderPublishers() {
    const q = ($('publishers-search')?.value || '').toLocaleLowerCase();
    const list = $('publishers-list');
    if (!list) return;

    setText('publishers-count', publishers.length);
    list.innerHTML = '';

    publishers
        .filter(p => (p.fullName || '').toLocaleLowerCase().includes(q))
        .forEach(p => {
            const row = document.createElement('div');
            row.dataset.publisherGender = p.gender || window.publisherGenderForName?.(p.fullName) || '';
            row.className = 'bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 flex justify-between items-center';
            row.innerHTML = `
                <b>${esc(p.fullName)}</b>
                <div class="flex gap-1">
                    <button onclick="editPublisher('${p.id}')" class="square-btn"><i class="fa-solid fa-pen"></i></button>
                    <button onclick="deletePublisher('${p.id}')" class="square-btn text-rose-400"><i class="fa-solid fa-trash"></i></button>
                </div>`;
            list.append(row);
        });
}
window.renderPublishers = renderPublishers;

window.addPublisher = async () => {
    const values = await dialog(tr('addPublisher'), [
        { label: tr('publishers'), placeholder: 'Иван Иванов' },
        { label: tr('gender'), type: 'select', options: [
            { value: '', label: tr('chooseGender') },
            { value: 'male', label: tr('male') },
            { value: 'female', label: tr('female') }
        ] }
    ]);
    const fullName = values?.[0]?.trim().replace(/\s+/g, ' ');
    if (!fullName) return;
    const gender = values[1];
    if (!['male', 'female'].includes(gender)) {
        alert(tr('chooseGender'));
        return;
    }

    if (publishers.some(p => norm(p.fullName) === norm(fullName))) {
        alert(tr('publisherExists'));
        return;
    }

    await saveUniqueRecord('publishers', {
        fullName,
        nameKey: norm(fullName),
        gender,
        createdAt: dateStr()
    });
};

window.editPublisher = async id => {
    const p = publishers.find(x => x.id === id);
    if (!p) return;

    const values = await dialog(
        lang === 'fr' ? 'Modifier le proclamateur' : 'Изменить возвещателя',
        [
            { label: tr('publishers'), value: p.fullName },
            { label: tr('gender'), type: 'select', value: p.gender || window.publisherGenderForName?.(p.fullName) || '', options: [
                { value: '', label: tr('chooseGender') },
                { value: 'male', label: tr('male') },
                { value: 'female', label: tr('female') }
            ] }
        ]
    );
    const fullName = values?.[0]?.trim().replace(/\s+/g, ' ');
    if (!fullName) return;
    const gender = values[1];
    if (!['male', 'female'].includes(gender)) {
        alert(tr('chooseGender'));
        return;
    }

    if (publishers.some(x => x.id !== id && norm(x.fullName) === norm(fullName))) {
        alert(tr('publisherExists'));
        return;
    }

    await saveUniqueRecord('publishers', {
        fullName,
        nameKey: norm(fullName),
        gender
    }, p);
};

window.deletePublisher = async id => {
    const p = publishers.find(x => x.id === id);
    if (!p) return;

    if (await confirmBox(`${lang === 'fr' ? 'Supprimer' : 'Удалить'} ${p.fullName}?`)) {
        await saveUniqueRecord('publishers', { fullName: p.fullName }, p, true);
    }
};

let pickerResolve = null;
let pickerSession = 0;
function pickPublisher() {
    return new Promise(resolve => {
        pickerResolve = { resolve, session: ++pickerSession };
        $('publisher-picker-search').value = '';
        renderPicker();
        $('publisher-picker-modal').classList.remove('hidden');
        $('publisher-picker-modal').classList.add('flex');
        $('publisher-picker-search').focus();
    });
}

function renderPicker() {
    const q = $('publisher-picker-search').value.toLocaleLowerCase();
    const list = $('publisher-picker-list');
    list.innerHTML = '';

    publishers
        .filter(p => (p.fullName || '').toLocaleLowerCase().includes(q))
        .forEach(p => {
            const button = document.createElement('button');
            const session = pickerResolve?.session;
            button.dataset.publisherGender = p.gender || window.publisherGenderForName?.(p.fullName) || '';
            button.className = 'w-full text-left p-3 rounded-xl bg-slate-950 hover:bg-indigo-950 border border-slate-800';
            button.textContent = p.fullName;
            button.onclick = () => closePicker(p, session);
            list.append(button);
        });
}
window.renderPicker = renderPicker;

function closePicker(p, session = pickerResolve?.session) {
    if (!pickerResolve || pickerResolve.session !== session) return false;
    const pending = pickerResolve;
    pickerResolve = null;
    $('publisher-picker-modal').classList.add('hidden');
    $('publisher-picker-modal').classList.remove('flex');
    pending.resolve(p || null);
    return true;
}
window.closePicker = () => closePicker(null);
window.currentPublisherPickerSession = () => pickerResolve?.session ?? null;
window.selectPublisherForPickerSession = (session, publisher) => closePicker(publisher, session);

function scheduleMidnight() {
    const now = new Date();
    const nextDay = new Date(now);
    nextDay.setDate(nextDay.getDate() + 1);
    nextDay.setHours(0, 0, 1, 0);

    midnightTimer = setTimeout(() => {
        if (view === 'territories') renderTerritories();
        scheduleMidnight();
    }, Math.max(1000, nextDay.getTime() - now.getTime()));
}

async function init() {
    const version = sessionVersion;
    try {
        const snapshot = await getDocs(collection(db, 'cities'));
        if (version !== sessionVersion || !isOwner()) return;
        cities = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        activeCityId = cities[0]?.id || null;
        renderCities();

        unsubCities = onSnapshot(
            collection(db, 'cities'),
            snap => {
                if (version !== sessionVersion || !isOwner()) return;
                const next = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                if (JSON.stringify(next) === JSON.stringify(cities)) return;

                cities = next;
                renderCities();

                if (activeCityId && !cities.some(c => c.id === activeCityId)) {
                    activeCityId = cities[0]?.id || null;
                    if (view === 'territories') {
                        if (activeCityId) window.showTerritoryCity(activeCityId);
                        else {
                            subscribeTerritories();
                            showHomePage();
                        }
                    }
                }

                if (view === 'territories') {
                    setText('active-city-title', cities.find(c => c.id === activeCityId)?.name || '');
                    updateMap();
                }
            },
            error => { if (version === sessionVersion && isOwner()) setDbError(error); }
        );

        // Автоматический импорт имён из истории больше не запускается.
        // Иначе удалённый возвещатель снова появлялся бы после перезапуска приложения.
        subscribePublishers();

        const status = $('db-status');
        if (status) {
            status.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400"></span>${tr('connected')}`;
        }

        applyText();
        showHomePage();
        scheduleMidnight();
    } catch (error) {
        if (version === sessionVersion && isOwner()) setDbError(error);
    }
}

// Inline event handlers must not leave rejected writes invisible to the user.
for (const name of [
    'addCity', 'renameCity', 'editCityMap', 'addTerritory', 'editTerritory',
    'issueTerritory', 'returnTerritory', 'editHistory', 'deleteHistory',
    'addPublisher', 'editPublisher', 'deletePublisher'
]) {
    const action = window[name];
    window[name] = async (...args) => {
        try {
            requireOwner();
            return await action(...args);
        } catch (error) {
            console.error('Save failed:', error);
            alert(tr(error.code?.startsWith('s13/') ? error.code.slice(4) : 'saveError'));
        }
    };
}

function clearSession() {
    sessionVersion++;
    territorySubscriptionVersion++;
    unsubTerritories?.();
    unsubCities?.();
    unsubPublishers?.();
    unsubTerritories = unsubCities = unsubPublishers = null;
    clearTimeout(midnightTimer);
    midnightTimer = null;
    window.closeDialog(false);
    window.closeConfirm(false);
    window.closePicker();
    window.closeHistory();
    cities = [];
    territories = [];
    publishers = [];
    activeCityId = null;
    territorySig = publisherSig = '';
    setTerritoriesReady(false);
    for (const id of ['grid', 'cities-container', 'publishers-list', 'publisher-picker-list', 'history-list', 'dialog-fields']) $(id).replaceChildren();
    for (const id of ['active-city-title', 'history-title', 'dialog-title', 'confirm-text', 'db-status']) setText(id, '');
    for (const id of ['st-free', 'st-busy', 'st-overdue', 'st-waiting', 'publishers-count']) setText(id, '0');
    $('publishers-search').value = '';
    $('publisher-picker-search').value = '';
    $('map-link').removeAttribute('href');
    $('city-menu').classList.add('hidden');
}

export function startApplication() {
    observeOwner(allowed => {
        clearSession();
        if (allowed) init();
    });
}
