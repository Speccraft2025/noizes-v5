<script>
  import { createEventDispatcher, onMount, tick } from 'svelte';

  export let value = '';
  export let id = '';

  const dispatch = createEventDispatcher();

  const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const longDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const monthDate = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
  const weekdayNames = Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(new Date(2024, 0, 7 + index)));

  const fromIso = (iso) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return null;
    const [year, month, day] = iso.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
  };
  const toIso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const sameDay = (left, right) => Boolean(left && right && left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth() && left.getDate() === right.getDate());
  const firstOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1);
  const daysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();

  const today = new Date();
  let visibleMonth = firstOfMonth(fromIso(value) || today);
  let activeDate = fromIso(value) || today;
  let open = false;
  let root;
  let trigger;

  $: selectedDate = fromIso(value);
  $: monthLabel = monthDate.format(visibleMonth);
  $: weeks = buildWeeks(visibleMonth);
  $: buttonLabel = selectedDate ? shortDate.format(selectedDate) : 'Choose release date';

  function buildWeeks(month) {
    const first = firstOfMonth(month);
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());
    return Array.from({ length: 6 }, (_, weekIndex) =>
      Array.from({ length: 7 }, (_, dayIndex) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + weekIndex * 7 + dayIndex))
    );
  }

  async function focusActiveDate() {
    await tick();
    root?.querySelector(`[data-date="${toIso(activeDate)}"]`)?.focus();
  }

  async function toggleCalendar() {
    open = !open;
    if (open) {
      activeDate = fromIso(value) || new Date();
      visibleMonth = firstOfMonth(activeDate);
      await focusActiveDate();
    }
  }

  function moveMonth(amount) {
    const next = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + amount, 1);
    const day = Math.min(activeDate.getDate(), daysInMonth(next.getFullYear(), next.getMonth()));
    visibleMonth = next;
    activeDate = new Date(next.getFullYear(), next.getMonth(), day);
  }

  async function moveFocus(days) {
    activeDate = new Date(activeDate.getFullYear(), activeDate.getMonth(), activeDate.getDate() + days);
    visibleMonth = firstOfMonth(activeDate);
    await focusActiveDate();
  }

  async function shiftFocusMonth(amount) {
    const nextMonth = new Date(activeDate.getFullYear(), activeDate.getMonth() + amount, 1);
    const day = Math.min(activeDate.getDate(), daysInMonth(nextMonth.getFullYear(), nextMonth.getMonth()));
    activeDate = new Date(nextMonth.getFullYear(), nextMonth.getMonth(), day);
    visibleMonth = firstOfMonth(activeDate);
    await focusActiveDate();
  }

  function handleCalendarKeydown(event) {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      open = false;
      tick().then(() => trigger?.focus());
    } else if (!open) return;
    else if (event.key === 'ArrowRight') { event.preventDefault(); moveFocus(1); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); moveFocus(-1); }
    else if (event.key === 'ArrowDown') { event.preventDefault(); moveFocus(7); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); moveFocus(-7); }
    else if (event.key === 'Home') { event.preventDefault(); moveFocus(-activeDate.getDay()); }
    else if (event.key === 'End') { event.preventDefault(); moveFocus(6 - activeDate.getDay()); }
    else if (event.key === 'PageUp') { event.preventDefault(); shiftFocusMonth(-1); }
    else if (event.key === 'PageDown') { event.preventDefault(); shiftFocusMonth(1); }
  }

  async function chooseDate(date) {
    activeDate = date;
    value = toIso(date);
    dispatch('change', value);
    open = false;
    await tick();
    trigger?.focus();
  }

  async function clearDate() {
    value = '';
    dispatch('change', value);
    open = false;
    await tick();
    trigger?.focus();
  }

  function handleOutside(event) {
    if (open && root && !root.contains(event.target)) open = false;
  }

  onMount(() => {
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  });
</script>

<svelte:window on:keydown={handleCalendarKeydown} />

<div class="date-picker" bind:this={root}>
  <button
    type="button"
    id={id || undefined}
    class="date-trigger"
    data-studio-control
    aria-label={selectedDate ? `Release date, ${longDate.format(selectedDate)}` : 'Choose release date'}
    aria-haspopup="dialog"
    aria-expanded={open}
    aria-controls="release-date-calendar"
    bind:this={trigger}
    on:click={toggleCalendar}
  >
    <span class="date-trigger-icon" aria-hidden="true">
      <svg viewBox="0 0 20 20" width="16" height="16" fill="none">
        <rect x="2.5" y="4" width="15" height="13" rx="2.2" stroke="currentColor" stroke-width="1.5" />
        <path d="M6.5 2.5v3M13.5 2.5v3M3 8h14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
      </svg>
    </span>
    <span class:date-placeholder={!selectedDate}>{buttonLabel}</span>
    <span class="date-trigger-chevron" aria-hidden="true">⌄</span>
  </button>

  {#if open}
    <div class="date-popover" id="release-date-calendar" role="dialog" aria-label="Choose release date">
      <div class="date-popover-header">
        <button type="button" class="month-nav" aria-label="Previous month" on:click={() => moveMonth(-1)}>‹</button>
        <strong id="release-date-month">{monthLabel}</strong>
        <button type="button" class="month-nav" aria-label="Next month" on:click={() => moveMonth(1)}>›</button>
      </div>
      <div class="calendar-grid" role="grid" aria-labelledby="release-date-month">
        <div class="calendar-weekday-row" role="row">
          {#each weekdayNames as weekday}<span role="columnheader">{weekday}</span>{/each}
        </div>
        {#each weeks as week}
          <div class="calendar-week" role="row">
            {#each week as date (`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`)}
              <button
                type="button"
                class="calendar-day"
                class:calendar-day-other={date.getMonth() !== visibleMonth.getMonth()}
                class:calendar-day-selected={sameDay(date, selectedDate)}
                class:calendar-day-today={sameDay(date, today)}
                role="gridcell"
                aria-label={longDate.format(date)}
                aria-selected={sameDay(date, selectedDate)}
                aria-current={sameDay(date, today) ? 'date' : undefined}
                tabindex={sameDay(date, activeDate) ? 0 : -1}
                data-date={toIso(date)}
                on:click={() => chooseDate(date)}
              >{date.getDate()}</button>
            {/each}
          </div>
        {/each}
      </div>
      <div class="date-popover-footer">
        <span>Local date</span>
        {#if selectedDate}<button type="button" class="clear-date" on:click={clearDate}>Clear date</button>{/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .date-picker { position: relative; width: 100%; }
  .date-trigger { display: flex; align-items: center; gap: 11px; width: 100%; min-height: 48px; padding: 11px 14px; border: 1px solid var(--border-dim); border-radius: 10px; color: #fff; background: rgba(255,255,255,.04); font: inherit; font-size: .95rem; text-align: left; cursor: pointer; transition: border-color .18s, box-shadow .18s, background .18s; }
  .date-trigger:hover, .date-trigger:focus-visible, .date-picker:has(.date-popover) .date-trigger { border-color: var(--spectral-violet); box-shadow: 0 0 0 3px rgba(123,92,240,.12); outline: none; }
  .date-trigger-icon { display: grid; place-items: center; width: 27px; height: 27px; border: 1px solid rgba(123,92,240,.32); border-radius: 8px; color: #d6caff; background: rgba(123,92,240,.14); font-size: .95rem; }
  .date-placeholder { color: var(--ink-muted); }
  .date-trigger-chevron { margin-left: auto; color: #c8b9ff; font-size: 1.1rem; }
  .date-popover { position: absolute; z-index: 40; top: calc(100% + 8px); left: 0; width: min(340px, calc(100vw - 48px)); padding: 14px; border: 1px solid rgba(180,160,255,.28); border-radius: 16px; color: #f7f4ff; background: #17151f; box-shadow: 0 20px 50px rgba(0,0,0,.55); }
  .date-popover-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
  .date-popover-header strong { font-size: .9rem; font-weight: 750; letter-spacing: .01em; }
  .month-nav { display: grid; place-items: center; width: 34px; height: 34px; border: 1px solid var(--border-dim); border-radius: 9px; color: #e6deff; background: rgba(255,255,255,.04); font: inherit; font-size: 1.35rem; line-height: 1; cursor: pointer; }
  .month-nav:hover, .month-nav:focus-visible { border-color: rgba(180,160,255,.5); background: rgba(123,92,240,.16); outline: none; }
  .calendar-grid { display: grid; gap: 3px; }
  .calendar-weekday-row, .calendar-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; }
  .calendar-weekday-row { margin-bottom: 2px; }
  .calendar-weekday-row span { padding: 5px 0; color: #c9c0df; font-size: .68rem; font-weight: 700; text-align: center; }
  .calendar-day { display: grid; place-items: center; width: 100%; aspect-ratio: 1; padding: 0; border: 1px solid transparent; border-radius: 9px; color: #f4f0ff; background: transparent; font: inherit; font-size: .8rem; font-variant-numeric: tabular-nums; cursor: pointer; }
  .calendar-day:hover, .calendar-day:focus-visible { border-color: rgba(180,160,255,.45); background: rgba(123,92,240,.2); outline: none; }
  .calendar-day-other { color: #837c93; }
  .calendar-day-today { border-color: rgba(216,197,255,.36); color: #e4d9ff; }
  .calendar-day-selected, .calendar-day-selected:hover { border-color: var(--spectral-violet); color: #fff; background: var(--spectral-violet); font-weight: 800; }
  .date-popover-footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--border-dim); color: #c9c0df; font-size: .7rem; }
  .clear-date { padding: 4px 7px; border: 0; border-radius: 6px; color: #ddd3ff; background: transparent; font: inherit; cursor: pointer; }
  .clear-date:hover, .clear-date:focus-visible { color: #fff; background: rgba(123,92,240,.16); outline: none; }
  @media (prefers-reduced-motion: reduce) { .date-trigger { transition: none; } }
</style>
