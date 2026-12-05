import { Platform } from 'react-native';
import {
  ExpoSpeechRecognitionModule,
  type ExpoSpeechRecognitionErrorEvent,
  type ExpoSpeechRecognitionResultEvent,
} from 'expo-speech-recognition';

export type HifzSpeechHandlers = {
  /** Résultat final (commit). */
  onUtterance: (text: string, alternatives: string[]) => void;
  /** Résultat partiel pour révéler plus vite (iOS surtout). */
  onPartialUtterance?: (text: string, alternatives: string[]) => void;
  onError?: (message: string) => void;
  /** Mots / phrases à venir pour biaiser l'ASR. */
  getContextualStrings?: () => string[];
};

type Subscription = { remove: () => void };

/**
 * Reconnaissance continue arabe.
 * Utilise les interim results pour réduire la latence (essentiel sur iOS).
 */
export class HifzSpeechSession {
  private subs: Subscription[] = [];
  private running = false;
  private wantRunning = false;
  private lastFinal = '';
  private lastPartial = '';
  private restartTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private handlers: HifzSpeechHandlers) {}

  static get isAvailable(): boolean {
    if (Platform.OS === 'web') return false;
    try {
      return ExpoSpeechRecognitionModule.isRecognitionAvailable();
    } catch {
      return false;
    }
  }

  static async requestPermission(): Promise<boolean> {
    try {
      const result = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      return !!result.granted;
    } catch {
      return false;
    }
  }

  async start() {
    this.wantRunning = true;
    this.lastFinal = '';
    this.lastPartial = '';
    this.attachListeners();
    await this.startNative();
  }

  async stop() {
    this.wantRunning = false;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    this.detachListeners();
    try {
      ExpoSpeechRecognitionModule.abort();
    } catch {
      // ignore
    }
    this.running = false;
  }

  private attachListeners() {
    this.detachListeners();
    this.subs.push(
      ExpoSpeechRecognitionModule.addListener('result', (ev) => {
        this.onResult(ev);
      })
    );
    this.subs.push(
      ExpoSpeechRecognitionModule.addListener('error', (ev) => {
        this.onError(ev);
      })
    );
    this.subs.push(
      ExpoSpeechRecognitionModule.addListener('end', () => {
        this.running = false;
        if (this.wantRunning) this.scheduleRestart();
      })
    );
  }

  private detachListeners() {
    for (const s of this.subs) {
      try {
        s.remove();
      } catch {
        // ignore
      }
    }
    this.subs = [];
  }

  private collectAlternatives(ev: ExpoSpeechRecognitionResultEvent): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const r of ev.results ?? []) {
      const t = r.transcript?.trim() ?? '';
      if (!t || seen.has(t)) continue;
      seen.add(t);
      out.push(t);
    }
    return out;
  }

  private onResult(ev: ExpoSpeechRecognitionResultEvent) {
    const alternatives = this.collectAlternatives(ev);
    const text = alternatives[0] ?? '';
    if (!text) return;

    if (!ev.isFinal) {
      // Ignore les interim trop courts / inchangés pour limiter le travail UI.
      if (text === this.lastPartial) return;
      if (text.length < 2) return;
      // N'envoyer que si le texte a grandi ou changé significativement.
      if (
        this.lastPartial &&
        text.length < this.lastPartial.length &&
        this.lastPartial.startsWith(text)
      ) {
        return;
      }
      this.lastPartial = text;
      this.handlers.onPartialUtterance?.(text, alternatives);
      return;
    }

    if (text === this.lastFinal) return;
    this.lastFinal = text;
    this.lastPartial = '';
    this.handlers.onUtterance(text, alternatives);
  }

  private onError(ev: ExpoSpeechRecognitionErrorEvent) {
    if (
      ev.error === 'aborted' ||
      ev.error === 'no-speech' ||
      ev.error === 'speech-timeout'
    ) {
      if (this.wantRunning) this.scheduleRestart();
      return;
    }
    if (ev.error === 'not-allowed') {
      this.wantRunning = false;
      this.handlers.onError?.('يلزم إذن الميكروفون لبدء مساعد الحفظ');
      return;
    }
    if (this.wantRunning) {
      this.scheduleRestart();
    }
  }

  private scheduleRestart() {
    if (this.restartTimer) clearTimeout(this.restartTimer);
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      if (this.wantRunning && !this.running) {
        void this.startNative();
      }
    }, 120);
  }

  private async startNative() {
    if (!this.wantRunning || this.running) return;
    try {
      const contextualStrings = this.handlers.getContextualStrings?.() ?? [];
      ExpoSpeechRecognitionModule.start({
        lang: 'ar-SA',
        interimResults: true,
        continuous: true,
        maxAlternatives: 5,
        requiresOnDeviceRecognition: false,
        addsPunctuation: false,
        iosTaskHint: 'dictation',
        contextualStrings: contextualStrings.slice(0, 50),
        androidIntentOptions: {
          EXTRA_LANGUAGE_MODEL: 'free_form',
          EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 700,
          EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 500,
          EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS: 400,
        },
      });
      this.running = true;
    } catch (err) {
      this.running = false;
      if (this.wantRunning) this.scheduleRestart();
      else {
        this.handlers.onError?.(
          err instanceof Error ? err.message : 'تعذّر تجهيز مساعد الحفظ'
        );
      }
    }
  }
}
