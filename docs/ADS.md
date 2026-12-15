# Plan uruchomienia reklam w Sureish

Reklamy są wyłączone w kodzie. Włączasz je krok po kroku, dopiero gdy strona działa pod własną domeną.

## Kolejność

1. **Wdróż stronę pod własną domeną.** Cloudflare Pages, domena w `src/config/site.ts` (`domain`). AdSense nie akceptuje adresów typu `localhost` ani cudzych subdomen, których nie kontrolujesz.
2. **Zbierz ruch i treść.** Zanim złożysz wniosek, strona powinna mieć działającą grę, archiwum pytań z odpowiedziami i źródłami, blog, stronę O nas, Politykę prywatności i Kontakt. Wszystko to już jest w projekcie. Przeczytaj i popraw teksty zastępcze (e-mail kontaktowy, polityka prywatności).
3. **Załóż konto AdSense** na adsense.google.com/start, podaj adres swojej strony i kraj płatności. Google weryfikuje właściciela strony (fragment kodu lub plik) i sprawdza zgodność z zasadami. Zwykle trwa to kilka dni, czasem 2 do 4 tygodni.
4. **Wpisz dwa identyfikatory** w `src/config/site.ts`: `adsensePublisherId` (format `ca-pub-XXXXXXXXXXXXXXXX`) oraz `adsenseUnitId` (numer jednej responsywnej jednostki reklamowej, którą tworzysz w AdSense w zakładce Reklamy). Ta jedna jednostka jest używana we wszystkich slotach. Dopóki któryś numer to PLACEHOLDER, reklamy się nie pokazują.
5. **Dodaj plik ads.txt** w `public/ads.txt` z linią: `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0` (podstaw własny numer).
6. **Zgoda na cookies (CMP).** Dla użytkowników z EOG, Wielkiej Brytanii i Szwajcarii potrzebujesz certyfikowanego przez Google CMP zgodnego z TCF. Najprościej: w AdSense, zakładka Prywatność i komunikaty, utwórz komunikat „Przepisy europejskie” i wstaw dostarczony tag. Do czasu uruchomienia CMP nie włączaj `live`.
7. **Sloty są już włączone** w `src/config/ads.ts` (poza `bottomAnchor`). Po wpisaniu obu numerów reklamy pojawiają się same. Jeśli chcesz mniej reklam, ustaw wybrane sloty na `false`. Sprawdź w telefonie, czy nic nie skacze.
8. **Mierz wpływ.** Po każdym dołożonym slocie sprawdź Lighthouse (CLS poniżej 0.1 według progów z quality-gates) i czas gry. Jeśli wynik się pogorszy, wyłącz ostatni slot.

## Gdzie są miejsca na reklamy

| Slot | Gdzie | Wysokość |
|---|---|---|
| `perQuestion` | pod każdym pytaniem dziennej zagadki, pod przyciskiem Lock in | 250 px |
| `practiceResult` | pod odpowiedzią po każdym pytaniu w treningu i trybie bez końca | 250 px |
| `belowResult` | pod wynikami zagadki | 250 px |
| `afterPuzzle` | na końcu ekranu wyników | 250 px |
| `homeInline`, `archiveInline`, `articleInline` | strony treści | 250 do 280 px |
| `bottomAnchor` | dół ekranu poza pytaniem (domyślnie wyłączony) | 50 px |

Każdy slot ma zarezerwowaną stałą wysokość, więc załadowanie reklamy nie przesuwa strony.

## Podgląd bez reklam

- W trybie deweloperskim (`npm run dev`) sloty pokazują przerywaną ramkę z nazwą.
- `showPlaceholders: true` w `src/config/ads.ts` pokazuje ramki także na produkcji, żeby ocenić układ bez reklam.

## Czego nie robić

- Nie klikaj własnych reklam i nie zachęcaj do tego graczy.
- Nie stawiaj reklamy między przyciskiem „Lock in” a polem odpowiedzi.
- Nie włączaj reklam przed działającym CMP dla ruchu z Europy.

## Alternatywa na start

Jeśli AdSense odrzuci wniosek z powodu małej ilości treści, rozbuduj blog i archiwum, poczekaj na ruch i złóż wniosek ponownie. W międzyczasie strona działa bez reklam.

## Uwaga o zarobku

Reklama przy każdym pytaniu daje więcej wyświetleń, ale zarobek zależy od zatwierdzenia strony, ruchu i stawek, których nie da się obiecać z góry. Jeśli gracze zaczną odchodzić, wyłącz `perQuestion` i zostaw sloty pod wynikami.
