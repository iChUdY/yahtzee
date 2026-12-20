# Yahtzee | Zimní stůl

Desktop a tablet: široká TV kompozice, herní kalíšek a bodovací tabule. Telefon: převzaté herní ovládání a výsledky. Účty a hry jsou samostatné, nesdílí databázi ani párování s Milionářem.

## Scénáře
- Host proti jednomu až třem botům bez účtu.
- 2–4 hráči místně, předání telefonu/tabletu mezi tahy.
- Online stůl po přihlášení. Veřejný seznam nebo jen kód/odkaz; chat v lobby a v partii.
- Profil s odehranými partiemi, výhrami, maximem a průměrem, plus online rekordy.
- Návrat po výpadku podle identity účtu a kódu stolu; žádný nový tah při znovupřipojení.

## Ověření
- Oddělené lokální účty: 4 skutečné relace, pátý účet odmítnut, role hostitele, chat přes WebSocket, 52 tahů, výsledky a obnovení účtu i výsledků po restartu.
- Mobilní dotykový WebKit 390 × 844: host proti botovi a předání telefonu druhému hráči. Tabletový WebKit a desktopové Chromium: skutečný stav hry, hod i zapsání skóre.
- Renderování celé TV hry není pixelově shodné s Androidem; široký layout je port do prohlížeče. Fyzický iPhone ani televize nebyly součástí tohoto ověření.
