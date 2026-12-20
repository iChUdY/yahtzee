# Yahtzee | Zimní stůl

Samostatný webový projekt v Projectoru. Produkce: https://hosting.pilsfree.net/chudy/yahtzee/

- **Proti počítači:** 1 člověk a 1–3 boti, klidně bez účtu.
- **Na střídačku:** 2–4 lidé na jediném zařízení, s potvrzením předání na dalším tahu. Bez účtu.
- **Online:** registrace přezdívkou a heslem, pozvánka odkazem/kódem, veřejný nebo neveřejný stůl, celkem maximálně čtyři hráči, chat před partií i během ní. Když se klient znovu připojí stejným účtem, sedne si na původní místo. Host může doplnit volná místa boty.
- **Účet:** vlastní historie, skóre a statistiky. Veřejný žebříček bere jen online partie s více lidmi. Partie hosta nevytváří záznam v žebříčku. Domácí partie uložená pod přihlášeným účtem se eviduje pouze pro první (přihlášené) místo.
- **Vzhled:** mobil používá upravenou integraci současného originálního webového ovladače. Pozadí, efekty, hudba a výsledková sekvence jsou ze hry GameCenter. Plocha pro široké obrazovky je webová rekonstrukce TV stolu, nikoli bitmapový otisk obrazovky Androidu. Složka `reference/` zachovává TV podklady použité při portu.

## Jak hra vypadá

<table>
<tr><th>iPhone · na výšku</th><th>iPad · na šířku</th></tr>
<tr>
<td><a href="docs/screenshots/iphone.png"><img src="docs/screenshots/iphone.png" alt="Webová hra na iPhonu: pět kostek, zlatý kalíšek a bodovací tlačítka" width="230"></a></td>
<td><a href="docs/screenshots/ipad.png"><img src="docs/screenshots/ipad.png" alt="Webová hra na iPadu: široký zimní stůl s modrým kalíškem a bodovací tabulkou" width="700"></a></td>
</tr>
</table>

Snímky z odehrané ukázkové partie ve WebKitu v rozměrech iPhonu a iPadu. Zobrazují webovou hru, ne nativní aplikaci.

## Port pro iPad a iPhone

Začni v [návodu pro iPadOS a iOS](docs/IPAD-PORT.md). Popisuje nativní postup i rychlý prototyp ve WebKitu, včetně ovládání, síťové hry, statistik a testů. Větev `main` obsahuje aktuální webovou hru; historický tag `v1.0.22` zachovává ranní export pro Android GameCenter.

Zdroj webu: Projector `b4c9c75`, který je nasazený na HUBu. Veřejný export neobsahuje databázi, registrace, chat, klíče, lokální konfiguraci ani historii pracovního repozitáře.

## Lokální spuštění

Node 26, JDK 17. Gradle wrapper potřebuje při prvním spuštění síť.

```sh
npm ci
npm run build
npm start
# http://127.0.0.1:4581/
```

Herní jádro vzniká z aktuální Kotlinové verze GameCenter s Kotlin/JS IR. JS úpravy jsou ohraničené rozhraním JSON a kolekcí; pravidla, RNG, boti, výpočet štěstí a titulů běží na serveru. Node 26 používá vestavěný SQLite pro účty, relace, rozehrané stoly a výsledky. WebSocket přenáší projekce a náhled třesení kalíškem, potvrzené tahy jdou přes HTTP a kontrolují místo i revizi. Klient ani síťová animace nemohou volit výsledek hodu.

Vývojové úložiště je `data/`; produkce používá trvalý adresář HUBu. Rozpracované stoly se po 14 dnech nečinnosti uklidí; výsledky účtů zůstávají. Hesla se neukládají v čitelné formě. Chat je uvnitř stolu a drží posledních 60 zpráv, nikoli veřejnou historii.

## Testy a vydání

```sh
npm test                        # přesné hodnocení, 4 účty / 52 tahů, chat, bot, restart
npx playwright install chromium webkit
QA_URL=http://127.0.0.1:4581/ npm test   # navíc rozhraní v prohlížeči
./scripts/deploy.sh --create    # poprvé; další vydání bez --create
```

Aplikace očekává odebrání prefixu routerem, ale všechny klientské URL jsou relativní. Private data ani reference se nenasazují.
