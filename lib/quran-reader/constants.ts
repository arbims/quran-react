// Constantes pour le lecteur de Quran (alignées mushaf Flutter : pages 2–604)
export const FIRST_PAGE = 2;
export const LAST_PAGE = 604;
export const PAGE_COUNT = 603;

export const HIFDH_KEY = 'HIFDH_PAGE';
export const LAST_READ_KEY = 'LAST_READ_PAGE';
export const SIDEBAR_WIDTH = 260;
export const SIDEBAR_WIDTH_LANDSCAPE = 320;

export const READING_REMINDER_KEY = 'reading_reminder';
export const AUDIO_DOWNLOAD_PREFERENCE_KEY = 'AUDIO_DOWNLOAD_PREFERENCE';
export const AUDIO_ZIP_FILENAME = 'audio.zip';

// URL de téléchargement direct du fichier ZIP
// ⚠️ OBLIGATOIRE : Cette URL doit être configurée pour que le téléchargement fonctionne
// 
// Options recommandées :
// 1. Dropbox (RECOMMANDÉ) : 
//    - Téléchargez audio.zip sur Dropbox
//    - Clic droit → Partager → Créer un lien
//    - Remplacez ?dl=0 par ?dl=1 dans le lien
//    - Exemple : 'https://www.dropbox.com/s/xxxxxxxxxxxxx/audio.zip?dl=1'
//
// 2. OneDrive : https://onedrive.live.com/download?cid=...&resid=...&authkey=...
//
// 3. Serveur web : https://votre-serveur.com/audio.zip
export const AUDIO_ZIP_DOWNLOAD_URL: string | null = 'https://www.dropbox.com/scl/fi/zuctw4rv9mur49x2o9xza/mohamedsehim.zip?rlkey=a5rslhsc4glrfi9sv4mvm1t2t&st=xrmn4u63&dl=1'