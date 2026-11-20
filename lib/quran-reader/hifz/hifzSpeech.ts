import { Platform } from 'react-native';
import {
  ExpoSpeechRecognitionModule,
  type ExpoSpeechRecognitionErrorEvent,
  type ExpoSpeechRecognitionResultEvent,
} from 'expo-speech-recognition';

export type HifzSpeechHandlers = {
  onUtterance: (text: string) => void;
  onError?: (message: string) => void;
};

type Subscription = { remove: () => void };

/**
 * Reconnaissance continue via le moteur système (arabe).
 * Redémarre automatiquement après `end` tant que la session est active.
 */
export class HifzSpeechSession {
  private subs: Subscription[] = [];
  private running = false;
  private wantRunning = false;
  private lastFinal = '';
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
    const result = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    return result.granted;
  }

  async start() {
    this.wantRunning = true;
    this.lastFinal = '';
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

  private onResult(ev: ExpoSpeechRecognitionResultEvent) {
    const text = ev.results[0]?.transcript?.trim() ?? '';
    if (!text) return;

    // Uniquement les résultats finaux — évite de rejouer un interim croissant
    // sur le matcher (comme les utterances CTC Flutter).
    if (!ev.isFinal) return;
    if (text === this.lastFinal) return;
    this.lastFinal = text;
    this.handlers.onUtterance(text);
  }

  private onError(ev: ExpoSpeechRecognitionErrorEvent) {
    // no-speech / aborted : redémarrer silencieusement en session.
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
    }, 350);
  }

  private async startNative() {
    if (!this.wantRunning || this.running) return;
    try {
      ExpoSpeechRecognitionModule.start({
        lang: 'ar-SA',
        interimResults: true,
        continuous: true,
        maxAlternatives: 1,
        requiresOnDeviceRecognition: false,
        addsPunctuation: false,
        androidIntentOptions: {
          EXTRA_LANGUAGE_MODEL: 'free_form',
          EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 1500,
          EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 1000,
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
