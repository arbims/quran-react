# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Coordonnées du mushaf Hafs Tajwid

Le surlignage audio et le masque de mémorisation utilisent les rectangles de
`assets/word_data/pages_gz`, dans le repère des JPEG embarqués. Les coordonnées
de référence de [Quran Pages](https://github.com/noureddin/quran-pages) (CC0)
sont recalées sur les scans Dar-ul-Ma'refa de l’application. Les images du
référentiel servent au calcul et ne sont pas incluses dans l’application.

Après une régénération du texte et des identifiants par `scripts/build-hafs-layouts.py`,
relancer `python3 scripts/align-hafs-layouts.py --write` (NumPy, Pillow et SciPy).
Ce deuxième script conserve les identifiants utilisés par l’index de recherche.
Pour contrôler une page sans modifier les données : `python3 scripts/align-hafs-layouts.py 604 --preview /tmp/hafs-preview`.
Tests : `node --test scripts/test-hafs-*.cjs`.

## Audio Hafs Mujawwad

L'édition par défaut est **Abdul Basit Abdul Samad – حفص، المصحف المجوّد**
(MP3Quran `51`, `r1`). **Al-Husary المجوّد** (`119`, `r2`) partage le même
schéma de minutages embarqués. L'édition Murattal (`53`, `r3`) reste
disponible et les préférences existantes sont conservées.

Les minutages des 6 236 versets Mujawwad sont embarqués et associés à cette
édition uniquement. Ils proviennent de
[Quran word timings on mp3quran.net recordings](https://huggingface.co/datasets/voltarostudio/quran-word-timings-mp3quran)
par voltarostudio ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)),
convertis en JSON par `python3 scripts/import-hafs-mujawwad-timings.py`
(toutes les éditions) ou `… husary` / `… abdulbasit` pour une seule.

Le mode **مساعد الحفظ** utilise la reconnaissance vocale native
(`expo-speech-recognition`, ar-SA). Pour une précision Hafs sur appareil,
les modèles spécialisés type [muhdur/tilawi-fastconformer-quran](https://huggingface.co/muhdur/tilawi-fastconformer-quran)
ou [Muno459/fastconformer-quran](https://huggingface.co/Muno459/fastconformer-quran)
restent une évolution possible ; le mushaf et le masque sont calés sur les
JPEG Tajwid embarqués (`align-hafs-layouts.py`).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
