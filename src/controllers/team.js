(function (CV) {
  "use strict";

  const { $, $$, esc, parseDate, fd } = CV.U;
  const { Bus } = CV;
  const api = CV.TeamApi;
  const routes = ["lunch", "birthdays", "vacations"];
  const months = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const pageSize = 200;
  const compactVacations = window.matchMedia?.("(max-width:700px)");
  const sections = {};
  const lunch = { rows: new Map(), stop: null, timer: null, load: 0 };
  const birthdays = { people: [], photos: new Map(), load: 0, month: new Date().getMonth() };
  const vacations = { people: [], periods: [], editing: null, load: 0, month: firstOfMonth(new Date()), view: "list" };

  let activeRoute;
  let sessionKey;
  let generation = 0;

  function profile() {
    const person = api.session?.profile;
    return person?.active && !api.recoveryPending ? person : null;
  }

  function managesTeam() {
    return ["admin", "manager"].includes(profile()?.role);
  }

  function canEdit(id) {
    const person = profile();
    return managesTeam() || (person?.role === "member" && person.id === id);
  }

  async function list(path) {
    const rows = [];
    for (let offset = 0; ; offset += pageSize) {
      const page = await api.request(path + "&limit=" + pageSize + "&offset=" + offset);
      rows.push(...page);
      if (page.length < pageSize) return rows;
    }
  }

  function people(includeBirthdays = false) {
    const fields = includeBirthdays ? ",birthday_month,birthday_day,photo_path,updated_at" : "";
    return list("profiles?select=id,display_name" + fields + "&active=eq.true&order=display_name.asc,id.asc");
  }

  function status(section, message, error = false) {
    const element = $("[data-team-status]", section);
    element.textContent = message;
    element.classList.toggle("team-error", error);
    element.hidden = !message;
  }

  function signIn(section) {
    const hint = api.recoveryPending ? "Conclua o cadastro da senha para acessar a equipe." : api.configured()
      ? "Entre com sua conta para consultar os dados da equipe."
      : "O compartilhamento precisa da configuração do Supabase.";
    section.innerHTML = '<div class="card"><p class="sub">' + hint +
      '</p><a class="btn" href="#/conta">Abrir conta</a></div>';
  }

  function loadFailed(section, message) {
    status(section, message + " Tente atualizar.", true);
  }

  function time(value) {
    return value ? value.slice(0, 5) : "";
  }

  function lunchValue(stored) {
    return stored?.starts_at ? time(stored.starts_at) + "–" + time(stored.ends_at) : "Sem horário";
  }

  function lunchShell() {
    const section = sections.lunch;
    section.innerHTML = '<div class="card"><div class="team-toolbar"><p class="sub">Horários compartilhados com a equipe.</p>' +
      '<button type="button" class="ib" data-lunch-refresh>Atualizar</button></div>' +
      '<p class="team-status" data-team-status role="status">Carregando horários…</p>' +
      '<div class="tw" role="region" aria-label="Grade de almoço"><table class="team-lunch" role="table">' +
      '<thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Pessoa</th>' +
      '<th scope="col" role="columnheader">Início</th><th scope="col" role="columnheader">Fim</th>' +
      '<th scope="col" role="columnheader">Ações</th></tr></thead><tbody role="rowgroup"></tbody></table></div></div>';
    $("[data-lunch-refresh]", section).onclick = refreshLunch;
  }

  function lunchCell(label, field) {
    return '<td role="cell"><span class="team-lunch-label" aria-hidden="true">' + label + "</span>" + field + "</td>";
  }

  function lunchRow(person) {
    const element = document.createElement("tr");
    element.setAttribute("role", "row");
    const name = esc(person.display_name);
    const heading = '<th scope="row" role="rowheader">' + name + '</th>';
    const row = { element, stored: null, revision: null, pending: false };
    if (canEdit(person.id)) {
      const formId = esc("lunch-" + person.id);
      const start = '<input type="time" form="' + formId + '" name="starts_at" aria-label="Início do almoço de ' + name + '">';
      const end = '<input type="time" form="' + formId + '" name="ends_at" aria-label="Fim do almoço de ' + name + '">';
      element.innerHTML = heading + lunchCell("Início", start) + lunchCell("Fim", end) +
        '<td role="cell"><form id="' + formId + '"><button class="ib" type="submit" disabled>Salvar</button></form>' +
        '<button class="ib team-reload-row" type="button" hidden>Usar horário atual</button>' +
        '<p class="mu team-row-status" role="status" hidden></p></td>';
      row.start = $("[name=starts_at]", element);
      row.end = $("[name=ends_at]", element);
      row.save = $("button[type=submit]", element);
      row.reload = $(".team-reload-row", element);
      row.feedback = $(".team-row-status", element);
      row.start.oninput = row.end.oninput = () => {
        row.error = "";
        updateLunchControls(row);
      };
      row.reload.onclick = () => acceptLunch(row);
      $("form", element).onsubmit = event => {
        event.preventDefault();
        saveLunch(person.id, row);
      };
    } else {
      element.innerHTML = heading + lunchCell("Início", "<span>—</span>") +
        lunchCell("Fim", "<span>—</span>") + '<td role="cell"></td>';
    }
    return row;
  }

  function acceptLunch(row) {
    row.revision = row.stored?.revision ?? null;
    row.currentStart = time(row.stored?.starts_at);
    row.currentEnd = time(row.stored?.ends_at);
    row.start.value = row.currentStart;
    row.end.value = row.currentEnd;
    row.error = "";
    updateLunchControls(row);
  }

  function isLunchDirty(row) {
    return row.start.value !== (row.currentStart ?? "") || row.end.value !== (row.currentEnd ?? "");
  }

  function updateLunchControls(row) {
    const conflict = row.revision !== (row.stored?.revision ?? null);
    const dirty = isLunchDirty(row);
    row.save.disabled = row.pending || conflict || !dirty;
    row.start.disabled = row.end.disabled = row.pending;
    row.reload.hidden = !conflict || row.pending;
    row.feedback.textContent = conflict
      ? "Horário atualizado em outra sessão. Agora está " + lunchValue(row.stored) + "."
      : row.error || "";
    row.feedback.hidden = !row.feedback.textContent;
  }

  function updateLunchRow(row, stored) {
    row.stored = stored;
    if (row.start) {
      if (!row.pending && !isLunchDirty(row)) acceptLunch(row);
      else updateLunchControls(row);
    } else {
      row.element.cells[1].lastElementChild.textContent = time(stored?.starts_at) || "—";
      row.element.cells[2].lastElementChild.textContent = time(stored?.ends_at) || "—";
    }
  }

  async function refreshLunch() {
    if (!profile() || activeRoute !== "lunch") return false;

    const load = ++lunch.load;
    const current = generation;
    const section = sections.lunch;
    try {
      const [staff, schedules] = await Promise.all([
        people(),
        list("lunch_schedules?select=user_id,starts_at,ends_at,revision&order=user_id.asc")
      ]);
      if (load !== lunch.load || current !== generation || activeRoute !== "lunch") return false;
      const byId = new Map(schedules.map(schedule => [schedule.user_id, schedule]));
      const ids = new Set(staff.map(person => person.id));
      for (const [id, row] of lunch.rows) {
        if (!ids.has(id)) {
          row.element.remove();
          lunch.rows.delete(id);
        }
      }

      const table = $("tbody", section);
      let next = table.firstChild;
      for (const person of staff) {
        let row = lunch.rows.get(person.id);
        if (!row) {
          row = lunchRow(person);
          lunch.rows.set(person.id, row);
        }
        row.element.cells[0].textContent = person.display_name;
        const stored = byId.get(person.id);
        if ((stored?.revision ?? 0) >= (row.stored?.revision ?? 0)) updateLunchRow(row, stored);
        if (row.element !== next) table.insertBefore(row.element, next);
        next = row.element.nextSibling;
      }
      status(section, staff.length ? "" : "Nenhuma pessoa cadastrada na equipe.");
      return true;
    } catch (_) {
      if (load === lunch.load && current === generation && activeRoute === "lunch") {
        loadFailed(section, "Falha ao carregar os horários.");
      }
      return false;
    }
  }

  async function saveLunch(user, row) {
    if (!canEdit(user) || row.save.disabled) return;
    const start = row.start.value;
    const end = row.end.value;
    if (Boolean(start) !== Boolean(end) || (start && end <= start)) {
      row.error = "Preencha os dois horários, com o fim após o início, ou deixe ambos vazios para limpar.";
      updateLunchControls(row);
      return;
    }
    row.pending = true;
    row.error = "";
    updateLunchControls(row);
    const current = generation;
    try {
      const saved = await api.rpc("save_lunch_schedule", {
        p_user_id: user,
        p_starts_at: start || null,
        p_ends_at: end || null,
        p_expected_revision: row.revision
      });
      if (generation !== current) return;
      const record = Array.isArray(saved) ? saved[0] : saved;
      if (record?.revision >= (row.stored?.revision ?? 0)) row.stored = record;
      acceptLunch(row);
      Bus.emit("toast", "Horário de almoço salvo.");
      refreshLunch();
    } catch (error) {
      if (generation !== current) return;
      row.error = error.code === "40001"
        ? "O horário mudou. Atualize a grade antes de salvar."
        : "Falha ao salvar o horário. Tente novamente.";
      if (error.code === "40001") refreshLunch();
    } finally {
      if (generation === current) {
        row.pending = false;
        updateLunchControls(row);
      }
    }
  }

  function firstOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  function daysInMonth(year, month) {
    return new Date(year, month + 1, 0).getDate();
  }

  function avatar(person) {
    const initials = person.display_name.split(/\s+/).slice(0, 2)
      .map(part => Array.from(part)[0] || "").join("").toLocaleUpperCase("pt-BR");
    const photo = person.photo_path
      ? '<img alt="" width="34" height="34" referrerpolicy="no-referrer" data-photo="' + esc(person.photo_path) + '" hidden>'
      : "";
    return '<span class="team-avatar" aria-hidden="true" title="' + esc(person.display_name) +
      '">' + esc(initials) + photo + "</span>";
  }

  function loadPhotos(container) {
    for (const image of $$("[data-photo]", container)) {
      const path = image.dataset.photo;
      const cached = birthdays.photos.get(path);
      if (!cached || cached.expires < Date.now()) {
        birthdays.photos.set(path, {
          url: api.signedPhoto(path).catch(() => null),
          expires: Date.now() + 30_000
        });
      }
      birthdays.photos.get(path).url.then(url => {
        if (!url || !image.isConnected) return;
        image.onload = () => { image.hidden = false; };
        image.onerror = () => { image.hidden = true; };
        image.src = url;
      });
    }
  }

  function birthdaysShell() {
    const section = sections.birthdays;
    section.innerHTML = '<div class="chips" role="tablist" aria-label="Aniversários">' +
      '<button class="chip on" type="button" role="tab" id="birthday-calendar-tab" aria-selected="true" aria-controls="birthday-calendar">Calendário</button>' +
      '<button class="chip" type="button" role="tab" id="birthday-self-tab" aria-selected="false" aria-controls="birthday-self" tabindex="-1" disabled>Meu aniversário</button></div>' +
      '<div id="birthday-calendar" role="tabpanel" aria-labelledby="birthday-calendar-tab">' +
      '<div class="card"><div class="team-toolbar"><h2 data-birthday-year></h2>' +
      '<button type="button" class="ib" data-birthday-refresh>Atualizar</button></div>' +
      '<p data-team-status class="team-status" role="status">Carregando aniversários…</p>' +
      '<div class="team-month-strip" data-birthday-months aria-label="Meses do ano"></div></div>' +
      '<div class="card" data-birthday-days hidden></div>' +
      '<div class="card team-birthday-greeting" data-birthday-greeting role="status" hidden></div></div>' +
      '<div class="card" id="birthday-self" role="tabpanel" aria-labelledby="birthday-self-tab" hidden>' +
      '<h2>Quando é o seu aniversário?</h2><p class="sub">A equipe verá o dia e o mês no calendário.</p>' +
      '<form><div class="fg"><div class="fld"><label for="birthday-self-day">Dia</label>' +
      '<input id="birthday-self-day" name="birthday_day" type="number" inputmode="numeric" min="1" max="31" required></div>' +
      '<div class="fld"><label for="birthday-self-month">Mês</label><select id="birthday-self-month" name="birthday_month" required>' +
      '<option value="">Selecione</option>' + months.map((name, month) =>
        '<option value="' + (month + 1) + '">' + CV.U.cap(name) + '</option>').join("") +
      '</select></div></div><div class="team-actions"><button class="btn" type="submit">Salvar aniversário</button>' +
      '<button class="ib" type="button" data-birthday-cancel>Cancelar</button></div>' +
      '<p class="team-status" data-team-status role="status" hidden></p></form></div>';
    const form = $("#birthday-self form", section);
    const tabs = $$('[role="tab"]', section);
    tabs.forEach(tab => {
      tab.onclick = () => {
        if (tab.getAttribute("aria-selected") !== "true") showBirthdayTab(tab);
      };
      tab.onkeydown = event => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs[1] : tabs.find(item => item !== tab);
        next.click();
      };
    });
    form.onsubmit = event => {
      event.preventDefault();
      saveOwnBirthday(form);
    };
    $("[data-birthday-cancel]", section).onclick = () => showBirthdayTab(tabs[0]);
    $("[data-birthday-refresh]", section).onclick = () => refreshBirthdays();
    $("[data-birthday-months]", section).onclick = event => {
      const button = event.target.closest("[data-month]");
      if (!button) return;
      birthdays.month = Number(button.dataset.month);
      renderBirthdayDays();
    };
  }

  function ownBirthday() {
    const id = api.session?.user?.id;
    return id && id === profile()?.id ? birthdays.people.find(person => person.id === id) : null;
  }

  function showBirthdayTab(tab, focus = true) {
    const section = sections.birthdays;
    const form = $("#birthday-self form", section);
    if (tab.disabled || form.hasAttribute("aria-busy")) return;
    CV.BirthdayCelebration?.stop();
    for (const item of $$('[role="tab"]', section)) {
      const selected = item === tab;
      item.classList.toggle("on", selected);
      item.setAttribute("aria-selected", String(selected));
      item.tabIndex = selected ? 0 : -1;
      $("#" + item.getAttribute("aria-controls"), section).hidden = !selected;
    }
    if (focus) tab.focus();
    const person = ownBirthday();
    form.elements.birthday_day.value = person?.birthday_day ?? "";
    form.elements.birthday_month.value = person?.birthday_month ?? "";
    status(form, "");
  }

  async function saveOwnBirthday(form) {
    const person = ownBirthday();
    if (!person?.updated_at || !form.isConnected || form.parentElement.hidden || form.hasAttribute("aria-busy")) return;
    const day = Number(form.elements.birthday_day.value);
    const month = Number(form.elements.birthday_month.value);
    if (!Number.isInteger(month) || month < 1 || month > 12 ||
      !Number.isInteger(day) || day < 1 || day > daysInMonth(2000, month - 1)) {
      status(form, "Confira o dia e o mês do seu aniversário.", true);
      form.elements.birthday_day.focus();
      return;
    }
    const current = generation;
    const version = profile().updated_at;
    form.setAttribute("aria-busy", "true");
    for (const control of form.elements) control.disabled = true;
    status(form, "Salvando aniversário…");
    let updatedAt;
    try {
      updatedAt = await api.rpc("save_profile_birthday", {
        p_user_id: person.id, p_birthday_day: day, p_birthday_month: month, p_expected_updated_at: person.updated_at
      });
    } catch (_) {
      if (current === generation) status(form, "Não foi possível salvar o aniversário. Tente novamente.", true);
      return;
    } finally {
      form.removeAttribute("aria-busy");
      for (const control of form.elements) control.disabled = false;
    }
    if (current !== generation || person !== ownBirthday()) return;
    const section = sections.birthdays;
    showBirthdayTab($("#birthday-calendar-tab", section), activeRoute === "birthdays");
    if (!updatedAt) {
      refreshBirthdays({ conflictMessage: "Seu cadastro mudou em outra sessão. Confira a data atual em Meu aniversário e tente novamente." });
      return;
    }
    const changes = { birthday_day: day, birthday_month: month, updated_at: updatedAt };
    Object.assign(person, changes);
    if (profile().updated_at === version) Object.assign(profile(), changes, { photo_path: person.photo_path });
    birthdays.month = month - 1;
    renderBirthdayCalendar(section);
    status(section, "Aniversário salvo.");
    if (activeRoute === "birthdays") {
      const selectedMonth = $('[data-month][aria-pressed="true"]', section);
      const selectedDay = $$(".team-day", section)[day - 1];
      for (const item of [selectedMonth, selectedDay]) {
        if (!item || item.classList.contains("team-leap-day")) continue;
        const strip = item.parentElement;
        const left = item.getBoundingClientRect().left - strip.getBoundingClientRect().left;
        strip.scrollLeft += left - (strip.clientWidth - item.offsetWidth) / 2;
      }
    }
  }

  function birthdaysForMonth(month) {
    return birthdays.people.filter(person => person.birthday_month === month + 1);
  }

  function renderBirthdayGreeting(section) {
    const today = CV.U.today();
    const year = Number(today.slice(0, 4));
    const celebrating = [];
    let nextDate;
    let nextNames = [];
    for (const person of birthdays.people) {
      const month = person.birthday_month - 1;
      const day = person.birthday_day;
      if (!Number.isInteger(month) || month < 0 || month > 11 ||
        !Number.isInteger(day) || day < 1 || day > daysInMonth(2000, month)) continue;

      let occurrenceYear = year;
      let date = dateKey(occurrenceYear, month, day);
      if (date === today) celebrating.push(person);
      while (date <= today || day > daysInMonth(occurrenceYear, month)) {
        date = dateKey(++occurrenceYear, month, day);
      }
      if (!nextDate || date < nextDate) {
        nextDate = date;
        nextNames = [];
      }
      if (date === nextDate) nextNames.push(person.display_name);
    }

    const panel = $("[data-birthday-greeting]", section);
    panel.hidden = false;
    const wishes = celebrating.map(person =>
      '<div class="team-birthday-wish">' + avatar(person) + '<div><p><strong>Feliz aniversário, ' + esc(person.display_name) +
      '!</strong></p><p>Que seu dia seja lindo! 🎉</p></div></div>'
    ).join("");
    const next = nextDate
      ? '<p class="team-birthday-name">' + esc(nextNames.join(", ")) + '</p><p>' + calendarDate(nextDate) + '</p>'
      : '<p>Nenhum aniversário cadastrado.</p>';
    panel.innerHTML = wishes + '<div><h2>Próximo aniversariante:</h2>' + next + '</div>';
    loadPhotos(panel);
    return celebrating.length > 0;
  }

  function renderBirthdayDays() {
    const section = sections.birthdays;
    for (const button of $$("[data-month]", section)) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.month) === birthdays.month));
    }

    const year = new Date().getFullYear();
    const month = birthdays.month;
    const name = CV.U.cap(months[month]);
    const days = daysInMonth(year, month);
    const staff = birthdaysForMonth(month);
    const panel = $("[data-birthday-days]", section);
    const peopleItems = items => items.length
      ? '<ul>' + items.map(person => "<li>" + avatar(person) + "<span>" +
        esc(person.display_name) + "</span></li>").join("") + "</ul>"
      : "";
    panel.innerHTML = "<h2>" + name + "</h2>" +
      (staff.length ? "" : '<p class="sub">Nenhum aniversário neste mês.</p>') +
      '<div class="team-day-strip" tabindex="0" role="region" aria-label="Dias de ' + months[month] + '">' +
      Array.from({ length: days }, (_, index) => {
        const day = index + 1;
        return '<div class="team-day"><span class="team-day-number">' + day + "</span>" +
          peopleItems(staff.filter(person => person.birthday_day === day)) + "</div>";
      }).join("") + "</div>" +
      (month === 1 && days === 28 && staff.some(person => person.birthday_day === 29)
        ? '<div class="team-day team-leap-day"><span class="team-day-number">29/02 · anos bissextos</span>' +
          peopleItems(staff.filter(person => person.birthday_day === 29)) + "</div>"
        : "");
    panel.hidden = false;
    loadPhotos(panel);
  }

  async function refreshBirthdays({ onOpen = false, conflictMessage = "" } = {}) {
    const section = sections.birthdays;
    if ($("#birthday-self form", section).hasAttribute("aria-busy")) return;
    showBirthdayTab($("#birthday-calendar-tab", section), false);
    const editor = $("#birthday-self-tab", section);
    editor.disabled = true;
    const load = ++birthdays.load;
    const current = generation;
    let birthdayToday;
    try {
      const staff = await people(true);
      if (current !== generation || load !== birthdays.load || activeRoute !== "birthdays") return;
      birthdays.people = staff;
      birthdays.photos.clear();
      editor.disabled = !ownBirthday()?.updated_at;
      birthdayToday = renderBirthdayCalendar(section);
      status(section, conflictMessage || (staff.length ? "" : "Nenhuma pessoa cadastrada na equipe."), !!conflictMessage);
    } catch (_) {
      if (current === generation && load === birthdays.load) loadFailed(section, "Falha ao carregar os aniversários.");
      return;
    }
    if (onOpen && birthdayToday) CV.BirthdayCelebration?.play();
  }

  function renderBirthdayCalendar(section) {
    $("[data-birthday-year]", section).textContent = "Aniversários em " + new Date().getFullYear();
    const birthdayToday = renderBirthdayGreeting(section);
    const strip = $("[data-birthday-months]", section);
    strip.innerHTML = months.map((name, month) => {
      const matches = birthdaysForMonth(month);
      const count = matches.length;
      return '<button type="button" class="team-month" data-month="' + month +
        '" aria-pressed="false" aria-label="' + name + ", " + count + (count === 1 ? " aniversário" : " aniversários") +
        '"><span>' + CV.U.cap(name) + '</span><span class="team-month-photos">' +
        matches.map(avatar).join("") + "</span></button>";
    }).join("");
    loadPhotos(strip);
    renderBirthdayDays();
    return birthdayToday;
  }

  function dateKey(year, month, day) {
    return String(year).padStart(4, "0") + "-" +
      String(month + 1).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  }

  function calendarDate(date) {
    return '<time datetime="' + esc(date) + '">' + fd(parseDate(date)) + '</time>';
  }

  function vacationsShell() {
    const section = sections.vacations;
    section.innerHTML = '<div class="card"><div class="team-toolbar"><h2 data-vacation-month aria-live="polite"></h2>' +
      '<div class="team-actions"><button class="ib" type="button" data-month-step="-1" aria-label="Mês anterior">‹</button>' +
      '<button class="ib" type="button" data-month-step="0">Hoje</button>' +
      '<button class="ib" type="button" data-month-step="1" aria-label="Próximo mês">›</button>' +
      '<button class="ib" type="button" data-vacation-refresh>Atualizar</button></div></div>' +
      '<div class="team-vacation-modes" data-vacation-modes role="group" aria-label="Exibição das férias" hidden>' +
      '<button class="chip" type="button" data-vacation-view="list">Lista por data</button>' +
      '<button class="chip" type="button" data-vacation-view="calendar">Calendário</button></div>' +
      '<div class="tw" data-vacation-calendar tabindex="0" role="region" aria-label="Calendário de férias"><table class="team-calendar">' +
      '<thead><tr>' + weekdays.map(day => '<th scope="col">' + day + "</th>").join("") +
      '</tr></thead><tbody></tbody></table></div>' +
      '<p class="team-status" data-team-status role="status">Carregando férias…</p></div>' +
      '<div class="grid g2 team-vacation-overview">' +
      '<div class="card"><div class="team-vacation-current" data-vacation-current role="status" hidden></div>' +
      '<h2>Próximas férias</h2><div data-vacation-upcoming aria-live="polite"><p class="team-status">Carregando…</p></div></div>' +
      '<div class="card" data-vacation-form hidden><h2>Novo período de férias</h2>' +
      '<form><div class="fg"><div class="fld" data-vacation-person hidden><label for="vacation-person">Pessoa</label>' +
      '<select name="user_id" id="vacation-person"></select></div>' +
      '<div class="fld"><label for="vacation-start">Primeiro dia</label><input required type="date" name="start_date" id="vacation-start"></div>' +
      '<div class="fld"><label for="vacation-end">Último dia</label><input required type="date" name="end_date" id="vacation-end"></div></div>' +
      '<div class="team-actions"><button type="submit" class="btn">Salvar período</button>' +
      '<button type="button" class="ib" data-vacation-cancel hidden>Cancelar edição</button></div>' +
      '<p class="team-status" data-team-status role="status" hidden></p></form></div></div>' +
      '<div class="card" data-vacation-periods><h2>Períodos no mês</h2><div data-vacation-list></div></div>';
    for (const button of $$("[data-vacation-view]", section)) {
      button.onclick = () => {
        vacations.view = button.dataset.vacationView;
        syncVacationView();
      };
    }
    syncVacationView();
    $("[data-vacation-refresh]", section).onclick = refreshVacations;
    for (const button of $$("[data-month-step]", section)) {
      button.onclick = () => {
        const step = Number(button.dataset.monthStep);
        const date = vacations.month;
        vacations.month = step
          ? new Date(date.getFullYear(), date.getMonth() + step, 1)
          : firstOfMonth(new Date());
        refreshVacations();
      };
    }

    const form = $("form", section);
    form.onsubmit = event => {
      event.preventDefault();
      saveVacation(form);
    };
    $("[data-vacation-cancel]", section).onclick = () => fillVacation(null);
    $("[data-vacation-list]", section).onclick = event => {
      if ($("button[type=submit]", form).disabled) return;
      const action = event.target.closest("[data-period]");
      const period = vacations.periods.find(item => item.id === action?.dataset.period);
      if (!period || !canEdit(period.user_id)) return;
      if (action.dataset.action === "delete") removeVacation(period, action);
      else {
        fillVacation(period);
        form.elements.start_date.focus();
      }
    };
  }

  function syncVacationView() {
    const section = sections.vacations;
    const modes = $("[data-vacation-modes]", section);
    if (!modes) return;

    const compact = compactVacations?.matches;
    const periods = $("[data-vacation-periods]", section);
    const overview = $(".team-vacation-overview", section);
    if (compact && periods.nextElementSibling !== overview) overview.before(periods);
    if (!compact && periods !== section.lastElementChild) section.append(periods);

    modes.hidden = !compact;
    periods.hidden = Boolean(compact && vacations.view === "calendar");
    $("[data-vacation-calendar]", section).hidden = Boolean(compact && vacations.view === "list");
    for (const button of $$("[data-vacation-view]", modes)) {
      const selected = button.dataset.vacationView === vacations.view;
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("on", selected);
    }
  }

  function fillVacation(period) {
    const panel = $("[data-vacation-form]", sections.vacations);
    const form = $("form", panel);
    vacations.editing = period;
    $("h2", panel).textContent = period ? "Editar período de férias" : "Novo período de férias";
    form.elements.start_date.value = period?.start_date || "";
    form.elements.end_date.value = period?.end_date || "";
    form.elements.user_id.value = period?.user_id || profile().id;
    form.elements.user_id.disabled = Boolean(period);
    $("[data-vacation-cancel]", panel).hidden = !period;
    status(form, "");
  }

  function renderVacationOverview(staff, periods, today) {
    const section = sections.vacations;
    const current = $("[data-vacation-current]", section);
    const upcoming = $("[data-vacation-upcoming]", section);
    const byUser = new Map(staff.map(person => [person.id, person.display_name]));
    const away = new Map();
    const next = [];
    for (const period of periods) {
      if (!byUser.has(period.user_id)) continue;
      if (period.start_date > today) next.push(period);
      else if (period.end_date >= today && period.end_date > (away.get(period.user_id) || "")) {
        away.set(period.user_id, period.end_date);
      }
    }

    current.hidden = !away.size;
    current.innerHTML = away.size ? '<h2>Em férias hoje</h2><ul class="team-vacation-summary-list">' +
      staff.filter(person => away.has(person.id)).map(person =>
        '<li><strong>Boas-Férias ' + esc(person.display_name) + '!!</strong><span>Até ' +
        calendarDate(away.get(person.id)) + '</span></li>'
      ).join("") + '</ul>' : "";
    upcoming.innerHTML = next.length
      ? '<ul class="team-vacation-summary-list" aria-label="Próximas férias" tabindex="0">' +
        next.map(period => '<li><strong>' + esc(byUser.get(period.user_id)) + '</strong><span>' +
          calendarDate(period.start_date) + ' a ' + calendarDate(period.end_date) + '</span></li>').join("") + '</ul>'
      : '<p class="team-status">Nenhum período de férias agendado.</p>';
  }

  async function refreshVacationOverview(staffRequest, today, current, load) {
    const periods = list("vacations?select=user_id,start_date,end_date&end_date=gte." + today +
      "&order=start_date.asc,id.asc");
    const data = await Promise.all([staffRequest, periods]).catch(() => null);
    if (current !== generation || load !== vacations.load) return;
    if (data) renderVacationOverview(...data, today);
    else {
      const section = sections.vacations;
      $("[data-vacation-current]", section).hidden = true;
      $("[data-vacation-upcoming]", section).innerHTML =
        '<p class="team-status team-error">Falha ao carregar as próximas férias. Tente atualizar.</p>';
    }
  }

  function renderVacationCalendar(periods, byUser) {
    const section = sections.vacations;
    const year = vacations.month.getFullYear();
    const month = vacations.month.getMonth();
    const days = daysInMonth(year, month);
    const lead = vacations.month.getDay();
    const today = CV.U.today();
    const cells = Array.from({ length: 42 }, (_, index) => {
      const day = index - lead + 1;
      if (day < 1 || day > days) return '<td class="team-calendar-empty"></td>';
      const iso = dateKey(year, month, day);
      const onLeave = [...new Set(periods.filter(period => period.start_date <= iso && period.end_date >= iso)
        .map(period => period.user_id))];
      return '<td><time datetime="' + iso + '"' + (iso === today ? ' aria-current="date"' : "") + ">" + day +
        "</time>" + (onLeave.length ? '<ul class="team-calendar-names" tabindex="0" aria-label="Pessoas de férias">' +
          onLeave.map(id => '<li>' + esc(byUser.get(id)) + '</li>').join("") + "</ul>" : "") + "</td>";
    });
    let table = "";
    for (let i = 0; i < cells.length; i += 7) table += "<tr>" + cells.slice(i, i + 7).join("") + "</tr>";
    $("tbody", section).innerHTML = table;
  }

  function renderVacations() {
    const section = sections.vacations;
    const byUser = new Map(vacations.people.map(person => [person.id, person.display_name]));
    const periods = vacations.periods.filter(period => byUser.has(period.user_id));
    renderVacationCalendar(periods, byUser);
    const panel = $("[data-vacation-form]", section);
    const form = $("form", panel);
    panel.hidden = !canEdit(profile().id);
    $("[data-vacation-person]", form).hidden = !managesTeam();
    if (managesTeam()) {
      const select = form.elements.user_id;
      const selected = select.value || profile().id;
      select.innerHTML = vacations.people.map(person =>
        '<option value="' + esc(person.id) + '">' + esc(person.display_name) + "</option>").join("");
      select.value = selected;
    }
    $("[data-vacation-list]", section).innerHTML = periods.length ? periods.map(period => {
      const name = esc(byUser.get(period.user_id));
      return '<div class="pi"><div><strong>' + name + "</strong><p>" + calendarDate(period.start_date) + " a " +
        calendarDate(period.end_date) + "</p></div>" +
        (canEdit(period.user_id) ? '<div class="team-actions"><button class="ib" type="button" data-action="edit" data-period="' +
          esc(period.id) + '">Editar</button><button class="ib" type="button" data-action="delete" data-period="' +
          esc(period.id) + '">Excluir</button></div>' : "") + "</div>";
    }).join("") : '<p class="mu">Sem férias registradas neste mês.</p>';
  }

  async function refreshVacations() {
    const section = sections.vacations;
    const load = ++vacations.load;
    const current = generation;
    const year = vacations.month.getFullYear();
    const month = vacations.month.getMonth();
    const heading = $("[data-vacation-month]", section);
    const title = CV.U.cap(months[month]) + " de " + year;
    if (heading.textContent !== title) {
      heading.textContent = title;
      renderVacationCalendar([], new Map());
      $("[data-vacation-list]", section).innerHTML = '<p class="team-status">Carregando períodos…</p>';
    }
    status(section, "Carregando férias…");
    const first = dateKey(year, month, 1);
    const last = dateKey(year, month, daysInMonth(year, month));
    const staffRequest = people();
    void refreshVacationOverview(staffRequest, CV.U.today(), current, load);
    try {
      const [staff, periods] = await Promise.all([staffRequest, vacationPeriods(first, last)]);
      if (current !== generation || load !== vacations.load) return;
      vacations.people = staff;
      vacations.periods = periods;
      renderVacations();
      status(section, "");
    } catch (_) {
      if (current === generation && load === vacations.load) {
        $("[data-vacation-list]", section).innerHTML = '<p class="team-status team-error">Não foi possível carregar os períodos.</p>';
        loadFailed(section, "Falha ao carregar as férias.");
      }
    }
  }

  function vacationPeriods(first, last) {
    return list("vacations?select=id,user_id,start_date,end_date,revision&start_date=lte." + last +
      "&end_date=gte." + first + "&order=start_date.asc,id.asc");
  }

  function periodPath(period) {
    return "vacations?id=eq." + encodeURIComponent(period.id) + "&revision=eq." + period.revision;
  }

  async function saveVacation(form) {
    if ($("button[type=submit]", form).disabled) return;
    const period = vacations.editing;
    const user = period?.user_id || (managesTeam() ? form.elements.user_id.value : profile()?.id);
    if (!user || !canEdit(user)) return;
    const start = form.elements.start_date.value;
    const end = form.elements.end_date.value;
    if (!start || !end || end < start) {
      status(form, "Escolha um último dia igual ou posterior ao primeiro.", true);
      return;
    }

    const controls = $$("input, select, button", form);
    for (const control of controls) control.disabled = true;
    const current = generation;
    try {
      const saved = await api.request(period ? periodPath(period) : "vacations", {
        method: period ? "PATCH" : "POST",
        body: period ? { start_date: start, end_date: end } : { user_id: user, start_date: start, end_date: end },
        headers: { Prefer: "return=representation" }
      });
      if (current !== generation) return;
      if (!saved?.length) {
        status(form, "O período mudou em outra sessão. Cancele a edição e abra o período atualizado.", true);
        refreshVacations();
        return;
      }
      fillVacation(null);
      const firstDay = dateKey(vacations.month.getFullYear(), vacations.month.getMonth(), 1);
      const lastDay = dateKey(vacations.month.getFullYear(), vacations.month.getMonth(),
        daysInMonth(vacations.month.getFullYear(), vacations.month.getMonth()));
      if (end < firstDay || start > lastDay) vacations.month = firstOfMonth(parseDate(start));
      Bus.emit("toast", "Período de férias salvo.");
      refreshVacations();
    } catch (_) {
      if (current === generation) status(form, "Falha ao salvar o período. Verifique as datas ou tente novamente.", true);
    } finally {
      if (current === generation) {
        for (const control of controls) control.disabled = false;
        form.elements.user_id.disabled = Boolean(vacations.editing);
      }
    }
  }

  async function removeVacation(period, button) {
    if (!window.confirm("Excluir este período de férias?")) return;
    button.disabled = true;
    const current = generation;
    try {
      const removed = await api.request(periodPath(period), {
        method: "DELETE",
        headers: { Prefer: "return=representation" }
      });
      if (current !== generation) return;
      if (removed?.length && vacations.editing?.id === period.id) fillVacation(null);
      Bus.emit("toast", removed?.length ? "Período excluído." : "O período mudou. Consulte a lista atualizada.");
      refreshVacations();
    } catch (_) {
      if (current === generation) Bus.emit("toast", "Falha ao excluir o período. Tente novamente.");
    } finally {
      button.disabled = false;
    }
  }

  function stopLunch() {
    lunch.stop?.();
    lunch.stop = null;
    clearTimeout(lunch.timer);
  }

  function openActive() {
    if (!sections[activeRoute]) return;
    if (!profile()) {
      signIn(sections[activeRoute]);
      return;
    }
    if (activeRoute === "lunch") {
      if (!lunch.stop) {
        lunch.stop = api.subscribe(() => {
          clearTimeout(lunch.timer);
          lunch.timer = setTimeout(refreshLunch, 120);
        });
      }
      refreshLunch();
    } else if (activeRoute === "birthdays") {
      refreshBirthdays({ onOpen: true });
    } else {
      refreshVacations();
    }
  }

  function sessionChanged() {
    const person = profile();
    const key = person ? person.id + ":" + person.role : api.recoveryPending ? "recovery" : null;
    if (key === sessionKey) return;
    sessionKey = key;
    generation++;
    stopLunch();
    CV.BirthdayCelebration?.stop();
    lunch.rows.clear();
    birthdays.people = [];
    birthdays.photos.clear();
    birthdays.month = new Date().getMonth();
    vacations.people = [];
    vacations.periods = [];
    vacations.editing = null;
    vacations.month = firstOfMonth(new Date());
    vacations.view = "list";
    if (person) {
      lunchShell();
      birthdaysShell();
      vacationsShell();
    } else {
      for (const route of routes) signIn(sections[route]);
    }
    openActive();
  }

  CV.TeamController = {
    init() {
      for (const route of routes) sections[route] = $("#v-" + route);
      sessionChanged();
      compactVacations?.addEventListener?.("change", syncVacationView);
      Bus.on("team:session", sessionChanged);
      Bus.on("route", route => {
        if (activeRoute === "lunch" && route.key !== "lunch") stopLunch();
        if (activeRoute === "birthdays" && route.key !== "birthdays") CV.BirthdayCelebration?.stop();
        activeRoute = route.key;
        openActive();
      });
      window.addEventListener("focus", () => {
        if (activeRoute === "lunch") refreshLunch();
      });
    }
  };
})(window.CV);
