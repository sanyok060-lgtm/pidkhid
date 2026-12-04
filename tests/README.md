# Автотести «Підходу»

Playwright + headless Chromium (WebKit у робочому середовищі немає). Тести клікають по справжньому інтерфейсу і читають IndexedDB.
Усе, що залежить від iOS (Safari, клавіатура, safe area, звук, Wake Lock), перевіряється лише на телефоні.

## Як запускати (хмарне середовище Claude)

Тести розраховані на такі теки:
- `/home/claude/tests/` — ці файли (сюди ж тести пишуть тимчасові `bad*.json`, копії тощо);
- `/home/claude/site/pidkhid/` — копія сайту, сервер `cd /home/claude/site && python3 -m http.server 8765 --bind 127.0.0.1`;
- `/home/claude/site2/pidkhid/` — змінна копія для тестів оновлення service worker, сервер на 8766;
- `/home/claude/work2/` — робоча збірка (`index.html`, `sw.js`); `/home/claude/old032/` — збірка 0.3.2 для тесту оновлення.

```sh
cd /home/claude/tests
NODE_PATH=/opt/npm-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node t7_program.js
# інша адреса збірки:
PIDKHID_BASE=http://127.0.0.1:8767/pidkhid/ NODE_PATH=... node t10_import2.js
```

`check.sh [файл]` — перевірка синтаксису вбудованого скрипту `index.html`.
`t4_sw.js` містить номер версії: після кожного підвищення VERSION його треба оновити.
`t9_real.js` чекає копію справжньої резервної копії в `/home/claude/realbackup/backup.json` — сам файл у репозиторій не кладемо.

## Що перевіряє

| Тест | Зміст |
|---|---|
| t1_flow | перший запуск, тренування, завершення, черга |
| t2_hints | підказка прогресії (~27 сценаріїв) |
| t3_backup | копія, відновлення, пошкоджені файли |
| t4_sw | оновлення через банер, кеш |
| t5_device | таймер, Wake Lock, обрив бази, журнал підходів |
| t6_perf | швидкодія, великий шрифт |
| t7_program | редактор, версії, цілі, імпорт, каталог |
| t8_migrate | оновлення 0.3.2 → поточна, копії туди й назад |
| t9_real | те саме на копії справжніх даних |
| t10–t14 | випадки, знайдені критиками Етапу 2 |
