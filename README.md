# Activity

Prywatna strona z treningami i zdrowiem z Garmina, Stravy i Hevy, w stylu liquid glass.
GitHub Actions pobiera dane kilka razy dziennie, szyfruje je Twoim hasłem i publikuje na GitHub Pages.

## Co widać

- **Dziś**, **Zdrowie**, **Treningi**: pojedynczy dzień, tydzień albo miesiąc. Tydzień i miesiąc to 7 i 30 dni do wybranego dnia, porównane z poprzednimi.
- **Kalendarz**: cały rok dzień po dniu. Kliknięcie otwiera wybrany dzień.
- **Cele**: tygodniowe cele treningu, biegania, snu i kroków. Startują z Twojej mediany, zmienisz je przyciskami.
- **Odkrycia**: rekordy oraz to, co w Twoich danych chodzi w parze, na przykład długość snu i HRV.
- **Ustawienia**: 12 teł, 8 stylów kafelków i 13 zestawów kolorów do dowolnego łączenia, nasycenie, przezroczystość szkła, mapa i stan aplikacji.

Wykresy mają z boku skalę. Najechanie albo dotknięcie pokazuje wartość z wybranego dnia.

Kliknięcie treningu otwiera szczegóły: mapę, tempo, tętno i wysokość na trasie, kilometry, strefy tętna albo serie z Hevy. Trasę można odtworzyć z góry albo w 3D: animacja zwalnia i przyspiesza razem z tempem. Mapa 3D ma prawdziwe ukształtowanie terenu (uwypuklone, skala jest podana pod mapą) oraz budynki, kamerę z bliska albo na całą trasę i pełny ekran. Bez terenu albo bez mapy widok 3D też działa, a wysokość pokazuje wtedy ściana wzdłuż trasy. Przebieg na trasie jest dostępny dla 60 ostatnich treningów ze Stravy i dociąga się po 30 na odświeżenie.

Styl, cele i inne ustawienia zapamiętuje przeglądarka na danym urządzeniu.

Gotowość liczy ta strona, a nie Garmin: porównuje HRV, tętno spoczynkowe i sen z Twoimi 60 poprzednimi dniami. 50 to typowy dzień.

Ten sam trening z kilku aplikacji pojawia się raz: serie z Hevy, tętno z Garmina.

## Uruchomienie

Na Windowsie pobierz i uruchom [Activity-konfiguracja.cmd](Activity-konfiguracja.cmd) (przycisk **Download raw file**). Zaloguj się do GitHuba i wklej klucze w pola. Kreator zapisze sekrety, włączy GitHub Pages, połączy Stravę i uruchomi stronę. Żeby zmienić klucz, uruchom go ponownie.

## Wszystkie klucze w jednym miejscu

Zamiast dodawać sekrety osobno, możesz utworzyć jeden o nazwie `KLUCZE` i wkleić do niego całość. Zbędne linie usuń:

```
DASHBOARD_PASSWORD=
GARMIN_PERSONAL_API_KEY=
HEVY_API_KEY=
STRAVA_CLIENT_ID=
STRAVA_CLIENT_SECRET=
STRAVA_CODE=
```

## Uruchomienie ręczne

1. **Settings → Pages → Source**: wybierz **GitHub Actions**.
2. **Settings → Secrets and variables → Actions → New repository secret**. Dodaj hasło i klucze aplikacji, których używasz:

| Sekret | Skąd |
|---|---|
| `DASHBOARD_PASSWORD` | Wymyśl hasło do strony, najlepiej 5 losowych słów (minimum 14 znaków) |
| `GARMIN_PERSONAL_API_KEY` | [Ustawienia Garmin Connect](https://connect.garmin.com/app/settings/personalApiToken) |
| `HEVY_API_KEY` | [Ustawienia Hevy](https://hevy.com/settings?developer), wymaga Hevy Pro |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` | [Ustawienia API Stravy](https://www.strava.com/settings/api), wymaga płatnej subskrypcji |
| `STRAVA_CODE` | Patrz niżej |

3. **Actions → Odśwież stronę → Run workflow**.

Bez hasła strona pokazuje dane przykładowe. Aplikacje bez kluczy są pomijane.

### Kod Stravy (jednorazowo)

W ustawieniach API Stravy wpisz `localhost` jako Authorization Callback Domain. Otwórz ten adres ze swoim Client ID:

```
https://www.strava.com/oauth/authorize?client_id=TWOJ_ID&response_type=code&redirect_uri=http://localhost&approval_prompt=force&scope=activity:read_all
```

Po zgodzie przeglądarka pokaże pustą stronę. Skopiuj z jej adresu wartość między `code=` a `&` do sekretu `STRAVA_CODE` i od razu uruchom workflow, bo kod szybko wygasa.

## Prywatność

- Strona i repozytorium są publiczne, ale dane są zaszyfrowane (AES-256-GCM, klucz z hasła przez PBKDF2, 600 tys. iteracji). Zaszyfrowany plik może pobrać każdy, więc siła hasła ma znaczenie.
- Klucze są tylko w sekretach GitHuba. Token Stravy i kopia danych leżą zaszyfrowane na gałęzi `state`, która nie ma historii.
- Kopia danych ze Stravy znika po 7 dniach bez odświeżenia, zgodnie z jej zasadami API.
- Mapę dostarcza [OpenFreeMap](https://openfreemap.org/privacy/). Widzi, o jaki fragment mapy prosi przeglądarka (czyli okolicę treningu) i jej adres IP. Po włączeniu 3D to samo widzi serwer Amazon (AWS), z którego pobierają się wysokości terenu. Żaden z nich nie dostaje przebiegu trasy, treningów ani hasła. Mapę można wyłączyć w Ustawieniach.
- Klucz Garmina wygasa najpóźniej po roku. Strona pokaże wtedy „Problem z danymi”.

## Praca lokalna

```
pip install -r requirements.txt pytest
python -m pytest
python -m sync.demo
python -m http.server -d site
```

## Wykorzystane projekty

- [garmin/connect-personal-api-python](https://github.com/garmin/connect-personal-api-python) (Apache 2.0): oficjalny klient Garmina
- [archisvaze/liquid-glass](https://github.com/archisvaze/liquid-glass) (MIT): mapa załamania światła
- [ewright3/hevy-py](https://github.com/ewright3/hevy-py): opis API Hevy
- [Manrope](https://github.com/sharanda/manrope) (OFL): krój pisma
- [Lucide](https://lucide.dev) (ISC): ikony
- [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) (BSD-3): mapa. Kafelki: [OpenFreeMap](https://openfreemap.org), [OpenMapTiles](https://www.openmaptiles.org), dane [OpenStreetMap](https://www.openstreetmap.org/copyright). Wysokości terenu: [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) ([źródła](https://github.com/tilezen/joerd/blob/master/docs/attribution.md))

### Zdjęcia

- Unsplash: [Jezioro](https://unsplash.com/photos/Dxod5pdRtsk) (Peter Thomas), [Dolina](https://unsplash.com/photos/M6XC789HLe8) (Aniket Doele), [Paproć](https://unsplash.com/photos/_1UF_3TlKcQ), [Fala](https://unsplash.com/photos/Ai2TRdvI6gM) (Nattu Adnan), [Kanion](https://unsplash.com/photos/WeYamle9fDM) (Ashim D'Silva), [Pomost](https://unsplash.com/photos/ces8_Bo7bhQ), [Dalia](https://unsplash.com/photos/iGrsa9rL11o) (Tj Holowaychuk), [Płatki](https://unsplash.com/photos/MpTdvXlAsVE) (Martin Adams), [Pastel](https://unsplash.com/photos/q8XSCZYh6D8) (Viktor Forgacs)
- Pexels: [Noc](https://www.pexels.com/photo/2440024/)
