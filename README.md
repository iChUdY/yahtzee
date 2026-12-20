# Yahtzee | Zimní stůl

> **Neoficiální, nezávislý projekt.** Hra vznikla s pomocí AI na základě popisu. Projekt není spojený s původním vydavatelem ani s vlastníky značky. Je poskytován „tak, jak je“, bez záruk; použití je na vlastní odpovědnost. [Původ souborů a licence](THIRD_PARTY_NOTICES.md).

Pět kostek, třináct kombinací a zimní stůl pro jednoho až čtyři hráče. V jednom repozitáři najdeš web, vlastní server pro online partie a nativní Android.

## Živé demo

### [Hrát Yahtzee v prohlížeči](https://hosting.pilsfree.net/chudy/yahtzee/)

**Přímá adresa:** <https://hosting.pilsfree.net/chudy/yahtzee/>

Demo běží na veřejném hostingu. Vlastní instalace tuto adresu nepotřebuje.

[Spustit vlastní server](docs/SELF-HOST.md) · [Sestavit Android](android/README.md) · [Portovat na iPhone a iPad](docs/IPAD-PORT.md)

| Režim | Kde hraješ | Připojení |
| --- | --- | --- |
| Proti počítači | Web a Android · 1 člověk, 1–3 boti | Bez účtu, offline |
| Na střídačku | Web a Android · 2–4 lidé na jednom zařízení | Bez účtu, offline |
| Online | Web · až 4 hráči, pozvánky, chat a výsledky | Vlastní server a účet na něm |

Ve webu je offline režim dostupný po prvním úplném načtení přes HTTPS nebo localhost.

## Aktuální funkce

- Nové 3D kostky se společnou perspektivou, tři stupně celoplošné oslavy Yahtzee a samostatná animace připsaných bodů.
- Pravidla žolíka a bonusů, přehledné výsledkové tabule, detail skóre, tituly a rekordy.
- Web navíc nabízí veřejné a soukromé stoly, diváky, chat v lobby i u stolu a reakce během hry. Na Androidu zůstává hra samostatná a offline.

## Jak hra vypadá

<table>
<tr><th>iPhone · na výšku</th><th>iPad · na šířku</th></tr>
<tr>
<td><a href="docs/screenshots/iphone.png"><img src="docs/screenshots/iphone.png" alt="Webová hra na iPhonu: pět kostek, zlatý kalíšek a bodovací tlačítka" width="230"></a></td>
<td><a href="docs/screenshots/ipad.png"><img src="docs/screenshots/ipad.png" alt="Webová hra na iPadu: široký zimní stůl s modrým kalíškem a bodovací tabulkou" width="700"></a></td>
</tr>
</table>

Snímky z webové hry ve WebKitu v rozměrech iPhonu a iPadu, nikoli z nativní aplikace.

## Web a online server

Node.js 26 a JDK 17:

```sh
npm ci
npm run build
npm start
# http://127.0.0.1:4581/
```

Herní pravidla, kostky, boti, štěstí a tituly mají společný Kotlinový základ. Web i server používají kompilaci Kotlin/JS. Offline partie se ukládají jen v prohlížeči. Online tahy kontroluje server; účty, stoly a výsledky má ve vlastní SQLite databázi. Po rozehrání online partie nepřecházejí výsledky z offline hry do veřejného žebříčku.

Viz [self-hosting a konfigurace](docs/SELF-HOST.md). Webový statický build je v `dist/site/`; pro online režim použij server v tomto repozitáři.

## Nativní Android

Viz [Android: sestavení a testy](android/README.md). Je to samostatná aplikace, ne plugin ani obal webu.

## Testy

```sh
npm test
npx playwright install chromium webkit
QA_URL=http://127.0.0.1:4581/ npm test
```

Rozšířený test online rozhraní se zapíná přes `QA_ONLINE_URL`; použij prázdnou testovací databázi, protože test založí účty a stůl. Offline test prověřuje i zásadní scénář: znovu načíst již uloženou webovou hru bez sítě.

Historický tag `v1.0.22` je původní export, ne vstupní verze pro nový port. Databáze, účty, chat a privátní konfigurace nejsou v repozitáři. [Poznámky k assetům a právům](THIRD_PARTY_NOTICES.md).
