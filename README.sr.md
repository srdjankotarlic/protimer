<p align="center">
  <img src="docs/icon.png" width="96" alt="ProTimer ikonica">
</p>

<h1 align="center">ProTimer</h1>

<p align="center"><strong>Stage timer otvorenog koda za događaje uživo, konferencije, prezentacije i OBS.</strong><br>Uslovi za zvanične instalacije nalaze se na stranici za preuzimanje. Program radi bez pretplate, vodenog žiga i vremenskog ograničenja.</p>

<p align="center"><a href="https://srdjankotarlic.github.io/protimer/download/"><strong>Nabavi ProTimer za Windows ili Mac</strong></a> · Uključen Stream Deck XL</p>
<p align="center">Zvanične instalacije tokom GitHub ponude koštaju <strong>1 USD jednokratno</strong>. <a href="https://srdjankotarlic.github.io/protimer/download/">Proveri aktuelnu cenu i nabavi paket</a>.</p>

**Glavna verzija je ProTimer 2.8.2 — Stream Deck je uključen.** Obojena LCD dugmad, odvojeni ACTIVE/SET prikazi i komande na jedan dodir, uključujući **T1 LIVE −/+10, −/+5 i −/+1 minut**. Native Elgato plugin i pravi, izmenljiv **XL Full 32 profil** dolaze uz Mac i Windows instalaciju. Potreban je Stream Deck 7.6+, ali ne Node, terminal niti Companion. [Novosti](docs/RELEASE-NOTES-2.8.2.md#srpski) · [Uputstvo](docs/STREAM-DECK.sr.md).

Za Stream Deck: instaliraj ProTimer 2.8.2 → **Control → Stream Deck → Instaliraj plugin i poveži** → potvrdi u Elgato aplikaciji → sačekaj vezu. Izaberi XL i **ProTimer XL · Full 32**, pa **Aktiviraj profil**; potvrdi prvi Elgato zahtev za instalaciju profila. Ne moraš ručno postavljati 32 tastera. Svaki naš taster možeš menjati i u Elgato editoru. Svakodnevni rad: T1/T2 → pripremi SET → START SET; zasebni PAUSE, PLAY ACTIVE i BLACK ON/OFF. Detalji i ograničenja su u uputstvu.

<p align="center">
  <a href="README.md"><strong>English</strong></a> ·
  <a href="https://srdjankotarlic.github.io/protimer/"><strong>Stranica proizvoda</strong></a> ·
  <a href="https://alternativeto.net/software/protimer/about/"><strong>AlternativeTo</strong></a> ·
  <a href="https://github.com/srdjankotarlic/protimer/discussions"><strong>Zajednica</strong></a> ·
  <a href="#preuzimanje"><strong>Preuzimanje</strong></a> ·
  <a href="#pokretanje-za-60-sekundi"><strong>Brzi početak</strong></a>
</p>

![ProTimer kontrola za događaje uživo, OBS, telefone i rundown](docs/screenshot-control.png)

## Preuzimanje

**[Kupi Kyron Studio](https://srdjankotarlic.github.io/protimer/kyron-studio/sr/)** za video-kajrone na Windows i Mac računaru.

**[Zvanične instalacije](https://srdjankotarlic.github.io/protimer/download/).** Na stranici su aktuelni uslovi za Windows x64, Mac Apple Silicon i Stream Deck XL plugin. Kada je aktivna ponuda uz uplatu, simboličan jednokratni iznos podržava razvoj, testiranje i održavanje. Plati sa ličnog GitHub naloga i prihvati automatsku pozivnicu. Obrada može potrajati. Sačuvaj instalacije; program nema pretplatu ni aktivacionu šifru. Izvorni kod ostaje besplatan pod MIT licencom.

**Ako već imaš ProTimer:** stariji updater ne može da se prijavi na privatni repo. Ako preuzimaš putem pozivnice, posle prihvatanja ručno preuzmi Setup/DMG i nadogradi postojeću aplikaciju. Za javne instalacije nije potrebna uplata. Dok je aktivna isporuka putem privatnih pozivnica, umesto package managera koristi zvanični instalacioni fajl.

Izaberi samo jedan instalacioni fajl. GitHubovi automatski **Source code** ZIP i TAR.GZ fajlovi nisu aplikacija.

| Računar | Preporučeni fajl |
|---|---|
| Apple Silicon Mac (M1 ili noviji) | **[Preuzmi macOS DMG](https://srdjankotarlic.github.io/protimer/download/)** |
| Windows 10/11 x64 | **[Preuzmi Windows Setup](https://srdjankotarlic.github.io/protimer/download/)** |

Za Windows bez instalacije postoji i [portable EXE](https://srdjankotarlic.github.io/protimer/download/). Za većinu korisnika je bolji Setup.

Svaki instalacioni fajl možeš da proveriš pomoću [ProTimer 2.8.2 SHA-256 checksum liste](https://srdjankotarlic.github.io/protimer/download/).

> Aplikacija još nije digitalno potpisana. Na Windowsu izaberi **More info → Run anyway** samo za fajl preuzet sa ovog repozitorijuma. Na macOS-u, ako je blokirana, otvori **System Settings → Privacy & Security → Open Anyway**.

## Novo u verziji 2.8.2

- **Sinhronizovane sekunde.** Odbrojavanje, štoperica i sat menjaju cifre na istoj granici sekunde, i kad ih pokreneš u različito vreme.
- **BLACKOUT u Kontroli.** Pregled sada prikazuje izabrani režim. „Sakrij sadržaj · zadrži pozadinu“ čuva izabranu boju ili providnost.
- **Tri nezavisna tajmera.** Uključi Tajmer 3 u Kontroli. Svaki može da radi kao odbrojavanje, štoperica ili sat. Za svaki ekran biraš jedan, bilo koja dva ili sva tri.
- **Proveri ažuriranje.** U dnu Kontrole proveri novu verziju, preuzmi paket i odaberi kada ćeš ga otvoriti. Za prelazak sa starije verzije pokreni Windows Setup u istom folderu, zameni Mac aplikaciju iz DMG-a ili zameni prenosivi EXE. [Uputstvo za nadogradnju](docs/RELEASE-NOTES-2.8.2.md#srpski)

- **Preglednija Kontrola.** Podešavanja se otvaraju po potrebi. **M** otvara polje za poruku.
- **Pouzdaniji rundown.** Automatski prelaz prati izmenjeni redosled, a planirani raspored ostaje tačan preko ponoći.

- **Nezavisna raspodela ekrana.** Dodeli svakom ekranu bilo koji uključen tajmer ili kombinaciju. Pošalji jedan izlaz ili sve dodeljene iz Kontrole.
- **Cifre preko slike.** Za HDMI svičer izaberi Luma ili Chroma pozadinu. [Uputstvo za više ekrana, Roland i ATEM](docs/MULTI-DISPLAY-KEYING.md#srpski).
- **Lakše povezivanje Stream Deck XL-a.** Instaliraj plugin iz Kontrole, potvrdi u Elgato aplikaciji i sačekaj vezu pre ručnog aktiviranja profila.
- **Deset fontova cifara.** U **Izgled i upozorenja → Font cifara** izaberi stari font, Piksel, Sajber ili još sedam stilova.

### Zadržane Stream Deck i timer funkcije

- **Native Stream Deck:** plugin i pravi XL profil dolaze uz Mac i Windows instalaciju. Svaka izvršna komanda radi na jedan dodir; profil se aktivira isključivo ručno.
- **Drugi red za T1 LIVE:** −10/+10, −5/+5 i −1/+1 minut. Odbrojavanje nastavlja, SET i Tajmer 2 ostaju nepromenjeni. Dugmad možeš sam menjati u Controlu ili Elgato editoru.
- **ACTIVE i SET odvojeno:** preseti/numerički unos pripremaju SET. START SET učitava i pušta; LOAD READY učitava bez puštanja. PAUSE i PLAY ACTIVE upravljaju već učitanim vremenom.
- **LIVE T1 / T1+T2 / T2 i BLACK ON/OFF:** stvarno slanje na ekran i vraćanje slike, bez resetovanja tajmera.
- **Opcije za oba tajmera:** uključi/isključi treptanje crvenog, prirodno zvonce na nuli i minus posle nule. Dodata je i provera veličine izlaza i odsecanja cifara.

Prilagođeni i sačuvani rasporedi ostaju. Samo netaknut početni raspored automatski dobija novi LIVE red. Na drugom računaru instaliraj istu 2.8.2 verziju i otvori instalaciju plugina iz Kontrole. [Plugin zasebno](https://srdjankotarlic.github.io/protimer/download/).

### Zadržano iz verzije 2.4.1

- **Zaseban Grid za svaki tajmer:** druga mreža i kockica na svakom displeju. Promena rezolucije jednog prozora više ne isključuje Grid drugog.
- **Jasan izbor „Podesi ekran“:** izaberi Tajmer 1 ili Tajmer 2 za veličinu prozora, cifre i Grid. Dodatni izbori se prikazuju samo kada su potrebni.
- **Sačuvana podešavanja:** položaji ostaju zapamćeni posle promene režima i ponovnog pokretanja. Prethodna podešavanja i rundown ostaju.

### Iz verzije 2.4

- **Dva tajmera na dva ekrana:** Tajmer 1 pošalji na jedan televizor, Tajmer 2 na drugi, iz iste kontrole.
- **Zasebne komande za prozore:** slanje, zatvaranje, veličina i pun ekran ne resetuju odbrojavanja.
- **Sve postojeće ostaje:** zajednički prikaz levo/desno ili gore/dole, rundown, OBS, QR i kontrola telefonom. Pri pokretanju se i dalje otvara samo Kontrola.

[Uputstvo za dva odvojena ekrana →](docs/SEPARATE-OUTPUTS.md#kratko-uputstvo-sr)

### Iz verzije 2.3

- **Doterana kontrola:** čitljivije oznake, ujednačena dugmad i mirniji izgled. Isti raspored i sve dosadašnje funkcije ostaju.
- **Pregledniji rundown:** izbor stavke ne prekida tajmer. Pripremi, pokreni, uredi, dupliraj, pomeri ili vrati obrisanu stavku; Start/Pauza/Nastavi, Prethodna/Sledeća i raspored su na jednom mestu.
- **Jasno povezivanje:** odvojeni su privatna kontrola telefonom, Tajmer/OBS i Backstage, uz označene QR kodove i jasne rezultate kopiranja/provere.

[Uputstvo za rundown i povezivanje →](docs/CONTROL-PANELS.md#kratko-uputstvo-sr)

### Sve prethodne funkcije ostaju

- **2.2.1 · Pokretanje samo Kontrole:** izlazni prozor se više ne otvara sam. Ti biraš monitor i klikneš **Pošalji na ekran** kada želiš.
- Unesi tačnu širinu i visinu izlaznog prozora ili izaberi HD / Full HD.
- Povećaj/smanji cifre i pomeri ih levo/desno i gore/dole. Pregled u kontroli ostaje centriran.
- Prikaži **dva nezavisna tajmera**, jedan pored drugog ili jedan iznad drugog, sa zasebnim vremenima i kontrolama.
- Za telefon izaberi mrežnu adresu, klikni **Proveri lokalnu adresu** i skeniraj novi **Daljinski** QR. Kontrola prikazuje greške i ponovo uspostavlja vezu.
- Online deljenje sada čeka da nova adresa bude spremna pre prve provere, kako prerana DNS greška ne bi blokirala povezivanje.

Postojeći rundown, boje, tekst, Grid, pragovi, poruke i Backstage ostaju dostupni. **Online deljenje je i dalje eksperimentalna usluga treće strane** — za nastup obezbedi lokalnu kontrolu i probaj telefon na stvarnoj mreži.

[Uputstvo za nove kontrole i povezivanje telefona](docs/OUTPUT-AND-PHONE-CONTROL.md#kratko-uputstvo-sr) · [Sve izmene u 2.8.2](docs/RELEASE-NOTES-2.8.2.md)

## Pokretanje za 60 sekundi

1. Otvori ProTimer. Otvara se samo **Kontrola**, bez automatskog prikazivanja izlaznog prozora publici.
2. Otvori **Trajanje**, upiši sate/minute/sekunde ili izaberi brzu vrednost, pa pritisni **START**.
3. Kada si spreman, izaberi monitor i klikni **Pošalji na ekran**. Zatim pomeraj/povećavaj Ekran mišem ili uključi prikaz preko celog ekrana iz Kontrole.
4. Za publiku na telefonima izaberi **QR** za Tajmer ili Backstage (samo za praćenje), pa **Prikaži QR publici**.

![ProTimer ekran sa odbrojavanjem](docs/demo.gif)

Kompletno uputstvo je u [engleskom README vodiču](README.md#how-to-use). Za pomoć koristi [Support](SUPPORT.md), postavi pitanje u [GitHub Discussions](https://github.com/srdjankotarlic/protimer/discussions) ili otvori precizan [GitHub issue](https://github.com/srdjankotarlic/protimer/issues/new/choose).

ProTimer je otvorenog koda pod [MIT licencom](LICENSE).
