const strings={
  setup:['Nastavit hru','Nastaviť hru','Game setup'], save:['Pokračovat ve hře','Pokračovať v hre','Continue game'],
  remote:['Hráč u TV','Hráč pri TV','TV player'], required:['Povinný hráč u TV','Povinný hráč pri TV','TV player required'],
  saved:['Novou hru místo uložené potvrď na TV.','Novú hru namiesto uloženej potvrď na TV.','Confirm replacing the saved game on the TV.'],
  botCount:['Počet počítačových hráčů','Počet počítačových hráčov','Computer players'],
  botLess:['Odebrat počítače','Odobrať počítače','Remove a computer'], botMore:['Přidat počítače','Pridať počítače','Add a computer'],
  check:['Zkontroluj na TV','Skontroluj na TV','Check the TV'], on:['Ano','Áno','Yes'], off:['Ne','Nie','No'],
  rollNo:['Hod','Hod','Roll'],scoreAt:['Tvé skóre','Tvoje skóre','Your score'], rollReady:['Hoď kostkami','Hoď kockami','Roll the dice'],
  rule:['Pět kostek · 13 kol','Päť kociek · 13 kôl','Five dice · 13 rounds'], playingAtTv:['Hraje se na TV','Hrá sa na TV','Playing on TV'],

  categories:['Jedničky|Dvojky|Trojky|Čtyřky|Pětky|Šestky|Trojice|Čtveřice|Full house|Malá postupka|Velká postupka|Yahtzee|Šance',
    'Jednotky|Dvojky|Trojky|Štvorky|Päťky|Šestky|Trojica|Štvorica|Full house|Malá postupka|Veľká postupka|Yahtzee|Šanca',
    'Ones|Twos|Threes|Fours|Fives|Sixes|Three of a kind|Four of a kind|Full house|Small straight|Large straight|Yahtzee|Chance'],
  title:['Yahtzee','Yahtzee','Yahtzee'], lobby:['Hráči u stolu','Hráči pri stole','At the table'],
  player:['Hráč','Hráč','Player'], roll:['Hodit','Hodiť','Roll'], shaken:['Pusť a hoď!','Pusť a hoď!','Release to roll!'],
  holding:['Klepnutím kostku vrať','Ťuknutím kocku vráť','Tap to release'],
  hold:['Ponechat kostku','Ponechať kocku','Keep die'], die:['Kostka','Kocka','Die'],
  left:['Zbývá hodů','Zostáva hodov','Rolls left'], choose:['Vyber bodovací políčko','Vyber bodovacie políčko','Choose a scoring box'],
  wait:['Hraje','Hrá','Playing'], you:['Jsi na řadě','Si na rade','Your turn'],
  phoneSound:['Zvuky hry na telefonu','Zvuky hry v telefóne','Game sounds on this phone'],
  table:['Tabulka','Tabuľka','Scores'], close:['Zavřít','Zavrieť','Close'], pause:['Pauza','Pauza','Pause'],
  round:['Kolo','Kolo','Round'], total:['Celkem','Celkovo','Total'], dice:['Kostky','Kocky','Dice'],
  done:['Zapsáno','Zapísané','Scored'], points:['Bodů','Bodov','Points'],
  upper:['Horní část','Horná časť','Upper section'], lower:['Dolní část','Dolná časť','Lower section'],
  bonus:['Bonus od 63','Bonus od 63','Bonus at 63'], extra:['Další Yahtzee','Ďalšie Yahtzee','Extra Yahtzees'],
  forced:['Povinná volba','Povinná voľba','Required category'], joker:['Žolík','Žolík','Joker'],
  youWatch:['Sleduješ hru','Sleduješ hru','Spectating'], away:['Odpojen','Odpojený','Offline'],
  resume:['Pokračovat','Pokračovať','Resume'], start:['Začít hrát','Začať hrať','Start game'],
  again:['Odveta','Odveta','Rematch'], menu:['Hlavní menu','Hlavné menu','Main menu'],
  back:['Zpět','Späť','Back'], ready:['Čekáme na spuštění na TV','Čakáme na spustenie na TV','Waiting for the TV to start'],
  waiting:['Čekáme na pokračování','Čakáme na pokračovanie','Waiting to resume'],
  results:['Výsledky','Výsledky','Final standings'], stopped:['Hra pozastavena','Hra pozastavená','On pause'],
  rolling:['Kostky se kutálejí…','Kocky sa kotúľajú…','Rolling…'],
  charge:['Zatřes kelímkem a pusť ho, nebo klepni','Zatras téglikom a pusť ho alebo ťukni','Shake the cup and release, or tap it'],
  keep:['Vyber kostky k ponechání, nebo zapiš body','Vyber kocky na ponechanie alebo zapíš body','Tap dice to hold, or choose a score'],
  select:['Zapsat body','Zapísať body','Record score'],
  scratch:['Zapsat nulu','Zapísať nulu','Score zero'],
  warn:['Do tohoto políčka už nepůjde znovu hrát.','Toto políčko už nebude možné vybrať.','This box cannot be used again.'],
  exit:['Vrátit se do menu?','Vrátiť sa do menu?','Return to the menu?'],
  cancel:['Zrušit','Zrušiť','Cancel'], error:['Tah nebyl potvrzen. Zkontroluj stav na TV.','Ťah nebol potvrdený. Skontroluj stav na TV.','Move not confirmed. Check the TV.'],
  na:['Zatím nelze vybrat','Zatiaľ nedostupné','Not available yet'],
  win:['Vítěz','Víťaz','Winner'], tie:['Remíza','Remíza','Tie'], first:['Začni hodem','Začni hodom','Roll to begin'],
  add:['Navíc','Navyše','Extra'], bots:['Počítač','Počítač','Computer'],
} as const
export type Key = keyof typeof strings
let idx:0|1|2=2
export function locale(lang:string) {
  idx=lang==='cs'?0:lang==='sk'?1:2
  document.documentElement.lang=['cs','sk','en'][idx]
}
export const t=(key:Key)=>strings[key][idx]
export const category=(at:number)=>t('categories').split('|')[at]??''
