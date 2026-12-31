# Task tracker

Next.js aplikace pro sledování času s přihlášením přes uživatelské jméno a heslo. Každý uživatel vidí a upravuje pouze své úkoly a historii. Registrace není dostupná.

## Nastavení Supabase

1. V Supabase SQL Editoru spusťte postupně migrace [202612310001_auth.sql](supabase/migrations/202612310001_auth.sql) a [202612310002_projects.sql](supabase/migrations/202612310002_projects.sql), případně je aplikujte svým běžným postupem přes Supabase CLI. Pokud je přihlášení již nastavené, spusťte jen novou migraci projektů. První migrace předpokládá existující tabulku `public.tasks` se sloupci `id`, `name`, `created`, `time`.
2. Do `.env.local` nastavte hodnoty podle [.env.example](.env.example):

   ```dotenv
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   APP_ORIGIN=https://localhost:3000
   ```

   Serverový klíč najdete v nastavení API projektu Supabase. Nepatří do proměnné s prefixem `NEXT_PUBLIC_`. Původní `NEXT_PUBLIC_SUPABASE_URL` a `NEXT_PUBLIC_SUPABASE_ANON_KEY` už aplikace nepoužívá.
3. Vytvořte uživatele v interaktivním terminálu:

   ```bash
   npm run user:create
   ```

   Příkaz se zeptá na uživatelské jméno a dvakrát na heslo; heslo se nezobrazuje a není součástí argumentů příkazu. Uživatelská jména mají 3–64 znaků (`a-z`, číslice, tečka, podtržítko, pomlčka), začínají písmenem nebo číslicí a nerozlišují velikost písmen. Hesla mají alespoň 12 znaků a nejvýše 72 bajtů v UTF-8 kvůli limitu bcrypt. Ukládají se jako bcrypt s cenou 12.

Stávající úkoly migrace zachová bez vlastníka; uživatelům se nezobrazují. Pro jejich přiřazení při vytvoření účtu použijte:

```bash
npm run user:create -- --claim-existing
```

Tato volba přiřadí novému uživateli všechny dosud nepřiřazené úkoly. U dalších účtů ji vynechte. Případné jiné rozdělení existujících úkolů udělejte nastavením jejich `user_id` v Supabase.

## Spuštění

Použijte Node.js 22 podle `.nvmrc`, spusťte `npm install` a pro lokální HTTPS:

```bash
npm run dev -- --experimental-https
```

Otevřete `https://localhost:3000` a potvrďte lokální vývojový certifikát. `APP_ORIGIN` musí odpovídat adrese aplikace. Cookie má vždy `Secure`; při vzdáleném nasazení je nutné HTTPS. Pro produkci nastavte `APP_ORIGIN` na skutečný původ aplikace a použijte `npm run build` a `npm start`.

## Projekty

Vedle „Add new task“ je „Add new project“ pro vytvoření projektu zadáním názvu. Tlačítko „Projects“ vlevo otevírá seznam projektů s úpravou názvu a potvrzeným smazáním. Při vytváření i úpravě úkolu lze vybrat jeden projekt nebo „Bez projektu“. Smazání projektu zachová úkoly a zruší jen jejich přiřazení. Projekty patří jednotlivým uživatelům; přiřadit lze pouze vlastní projekt. Nová migrace přidává tabulku `projects` a nullable cizí klíč `tasks.project_id`; stávající úkoly zůstávají bez projektu.

## Statistics

Ikona grafu vedle uživatelského jména otevírá `/statistics`. Vybrat lze celý kalendářní rok nebo konkrétní měsíc. Sloupcový a kruhový graf rozdělují zaznamenaný čas podle projektů; nezařazené úkoly jsou pod „Bez projektu“. Čas se počítá z uložené hodnoty `tasks.time` podle data úkolu `tasks.created` a aktuálního přiřazení projektu, s hranicemi období podle časové zóny prohlížeče. API `/api/statistics` vyžaduje session a načítá pouze vlastní data po stránkách, aby součty neomezil výchozí limit počtu řádků Supabase. Nová databázová migrace není potřeba.

## Přihlášení a API

- `/login` zobrazuje nevypínatelný přihlašovací modal. Odhlášený návštěvník hlavní stránky je přesměrován sem; komponenty úkolů ani jejich API požadavky se nespouštějí.
- Jediným veřejným API je `POST /api/auth/login`. `GET /api/auth/session`, `POST /api/auth/logout` a všechny operace `/api/tasks`, `/api/projects` a `/api/statistics` vyžadují platnou session, jinak vracejí `401`.
- Session je náhodný 256bitový token v cookie `__Host-task-tracker-session`, s `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/` a platností 12 hodin. Supabase ukládá pouze SHA-256 otisk tokenu. Každý požadavek kontroluje platnost v databázi i aktivní účet. Odhlášení session odstraní; další přihlášení ve stejném prohlížeči vydá nový token a zneplatní původní.
- Zápisy včetně přihlášení vyžadují shodný `Origin` a `Content-Type: application/json`. JSON tělo má limit 4 KiB. Odpovědi API se necachují.
- Přihlášení povoluje nejvýše 5 pokusů za 15 minut na normalizované uživatelské jméno; limit je atomický a sdílený v databázi. Úspěšné přihlášení limit resetuje.
- Databázová migrace zapíná RLS a odebírá přístup rolím `anon` a `authenticated`. Prohlížeč se k Supabase nepřipojuje. Server u každé operace úkolů filtruje `user_id` podle ověřené session.

Účet lze zablokovat nastavením `app_users.disabled = true`; projeví se při dalším požadavku. Pro zneplatnění všech jeho přihlášení smažte jeho záznamy z `app_sessions`. Při údržbě můžete mazat expirované session (`expires_at <= now()`) a staré záznamy pokusů (`window_start <= now() - interval '15 minutes'`).

## Ověření

```bash
npm run lint
npx tsc --noEmit
npm test
```

Pro test v prohlížeči nejprve nainstalujte Chromium přes `npx playwright install chromium`, nebo nastavte `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` na existující binárku. Testy spouštějí izolovanou aplikaci a místní simulaci Supabase na portech 3100 a 3101 a nepoužívají skutečný projekt. Ověřují přihlášení, cookie, vypršení a revokaci session, ochranu API, oddělení uživatelů, validaci a omezení pokusů. SQL test [auth.sql](supabase/tests/auth.sql) spusťte proti testovací databázi s aplikovanou migrací; všechny změny vrací zpět.

## Licence

[MIT](LICENSE)
