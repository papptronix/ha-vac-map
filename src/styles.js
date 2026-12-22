export const CSS = `
  :host { display: block; }
  .vm { position: relative; padding: 12px 12px 8px; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; --vm-motion: #a855f7;
        --vm-bad: var(--error-color, #db4437); --vm-good: var(--success-color, #43a047); }
  button { font: inherit; }
  .top { display: flex; align-items: center; gap: 4px 10px; flex-wrap: wrap; }
  .seg { display: inline-flex; background: color-mix(in srgb, var(--primary-text-color) 8%, transparent); border-radius: 999px; padding: 3px; }
  .seg button { all: unset; cursor: pointer; padding: 4px 12px; border-radius: 999px; font-size: 13px; font-weight: 500; color: var(--secondary-text-color); }
  .seg button.sel { background: var(--card-background-color, #fff); color: var(--primary-text-color); box-shadow: 0 1px 3px rgba(0,0,0,.15); }
  .wide .seg, .one .seg { display: none; }
  .sum { font-size: 13px; color: var(--secondary-text-color); margin: 4px 2px; min-height: 1.3em; flex: 1 1 auto; display: flex; flex-wrap: wrap; gap: 2px 12px; }
  .sum button { all: unset; cursor: pointer; }
  .sum span, .sum button { display: inline-flex; align-items: center; gap: 4px; }
  .sum svg { fill: currentColor; flex: none; }
  .sum .bad { color: var(--vm-bad); font-weight: 600; }
  .sum .warn { color: var(--warning-color, #f4b400); font-weight: 600; }
  .sum .good { color: color-mix(in srgb, var(--vm-good) 75%, var(--primary-text-color)); font-weight: 600; }
  .stage { position: relative; width: 100%; margin-top: 4px; }
  canvas { display: block; width: 100%; height: 100%; touch-action: pan-y; outline: none; }
  .ov { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  .lbl { position: absolute; transform: translate(-50%, -50%); text-align: center; white-space: nowrap; }
  .nm { all: unset; display: block; font-size: 12.5px; font-weight: 600; color: var(--primary-text-color); line-height: 1.15;
        text-shadow: 0 0 6px var(--card-background-color, #fff), 0 0 2px var(--card-background-color, #fff); }
  .row { display: flex; gap: 6px; justify-content: center; align-items: center; margin-top: 3px; }
  .row:empty { display: none; }
  .chip { padding: 1px 8px; border-radius: 999px; font-size: 12px; font-weight: 700; box-shadow: 0 1px 3px rgba(0,0,0,.18); }
  .ob::before { content: ""; position: absolute; inset: -10px -6px; }
  .art { width: 26px; height: 26px; border-radius: 6px; object-fit: cover; box-shadow: 0 1px 3px rgba(0,0,0,.25); }
  .ob { all: unset; pointer-events: auto; cursor: pointer; position: absolute; transform: translate(-50%, -50%); width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center;
        background: var(--card-background-color, #fff); box-shadow: 0 1px 4px rgba(0,0,0,.25); fill: var(--secondary-text-color); }
  .ob.hide { display: none !important; }
  .ob.lk { fill: var(--vm-good); }
  .ob.lk.alert { fill: #fff; background: var(--vm-bad); }
  .ob.lk.na { fill: var(--warning-color, #f4b400); }
  .ob.bot { transform: translate(-50%, calc(-100% - 6px)); fill: #fff; background: #0ea5e9; box-shadow: 0 0 0 2px var(--card-background-color, #fff), 0 2px 6px rgba(0,0,0,.4); }
  .ob.bot.busy { animation: vm-bot 1.6s ease-in-out infinite; }
  @keyframes vm-bot { 0%, 100% { box-shadow: 0 0 0 2px var(--card-background-color, #fff), 0 0 0 2px rgba(14,165,233,.6); } 50% { box-shadow: 0 0 0 2px var(--card-background-color, #fff), 0 0 0 11px rgba(14,165,233,0); } }
  .ob.reset { left: auto; right: 6px; bottom: 6px; top: auto; transform: none; width: 34px; height: 34px; }
  .cap { position: absolute; transform: translate(-50%, 0); font-size: 13px; font-weight: 600; color: var(--secondary-text-color); }
  .msg { padding: 40px 20px; text-align: center; color: var(--secondary-text-color); line-height: 1.5; }
  .msg b { display: block; color: var(--primary-text-color); font-size: 16px; margin-bottom: 4px; }
  .sheet { position: absolute; left: 8px; right: 8px; bottom: 8px; max-height: 70%; overflow: auto; background: var(--ha-card-background, var(--card-background-color, #fff)); background-color: var(--card-background-color, #fff);
           color: var(--primary-text-color); border-radius: 16px; box-shadow: 0 6px 28px rgba(0,0,0,.35); padding: 12px 14px; user-select: none; max-width: 420px; margin: 0 auto; }
  .sheet header { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 600; }
  .sheet header span { flex: 1; }
  .sheet .x { all: unset; cursor: pointer; width: 36px; height: 36px; display: grid; place-items: center; border-radius: 50%; fill: var(--secondary-text-color); }
  .sheet .r { display: flex; gap: 8px; align-items: center; min-height: 40px; border-top: 1px solid var(--divider-color, #8883); font-size: 14px; }
  .sheet .n { all: unset; flex: 1; min-height: 40px; display: flex; align-items: center; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
  .sheet .r em { font-style: normal; color: var(--secondary-text-color); }
  .sheet .tg { all: unset; cursor: pointer; width: 42px; height: 24px; border-radius: 999px; background: color-mix(in srgb, var(--primary-text-color) 22%, transparent); position: relative; transition: background .2s; }
  .sheet .tg::after { content: ""; position: absolute; left: 3px; top: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: transform .2s; }
  .sheet .tg[aria-checked=true] { background: var(--primary-color); }
  .sheet .tg[aria-checked=true]::after { transform: translateX(18px); }
  .sheet .all { all: unset; cursor: pointer; font-size: 13px; font-weight: 600; color: var(--primary-color); padding: 8px; }
  .ob:focus-visible, .nm:focus-visible, .sum button:focus-visible, .seg button:focus-visible, .sheet button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { .ob.bot.busy { animation: none; } }
`;
