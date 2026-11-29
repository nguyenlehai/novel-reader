import { Headphones, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '~/components/ui/button'
import { t } from '~/lib/i18n'
import { market } from '~/lib/market'

type TtsControlsProps = {
    paragraphs: string[]
    onFinished?: () => void
}

const RATES = [1, 1.25, 1.5, 2, 2.5, 3] as const
const SLEEP_MINUTES = [0, 15, 30, 60] as const

function pickVoice(): SpeechSynthesisVoice | undefined {
    const voices = window.speechSynthesis.getVoices()
    const lang = market.locale.toLowerCase()
    return voices.find(voice => voice.lang.toLowerCase() === lang)
        ?? voices.find(voice => voice.lang.toLowerCase().startsWith(market.lang))
}

/** Free in-browser text-to-speech with speed control and a sleep timer. */
export function TtsControls({ paragraphs, onFinished }: TtsControlsProps) {
    const [supported, setSupported] = useState(false)
    const [playing, setPlaying] = useState(false)
    const [rate, setRate] = useState<number>(1.25)
    const [sleep, setSleep] = useState<number>(0)
    const stopAt = useRef<number | null>(null)

    useEffect(() => {
        setSupported(typeof window !== 'undefined' && 'speechSynthesis' in window)
        return () => {
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel()
            }
        }
    }, [])

    const stop = () => {
        window.speechSynthesis.cancel()
        setPlaying(false)
    }

    const speakFrom = (index: number) => {
        const text = paragraphs[index]
        const expired = stopAt.current !== null && Date.now() >= stopAt.current
        if (text === undefined || expired) {
            setPlaying(false)
            if (text === undefined) {
                onFinished?.()
            }
            return
        }
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.lang = market.locale
        utterance.rate = rate
        const voice = pickVoice()
        if (voice) {
            utterance.voice = voice
        }
        utterance.onend = () => speakFrom(index + 1)
        utterance.onerror = () => setPlaying(false)
        window.speechSynthesis.speak(utterance)
    }

    const start = () => {
        window.speechSynthesis.cancel()
        stopAt.current = sleep > 0 ? Date.now() + sleep * 60_000 : null
        setPlaying(true)
        speakFrom(0)
    }

    if (!supported) {
        return null
    }
    return (
        <div className="flex flex-wrap items-center gap-2 text-sm">
            {playing
                ? <Button size="sm" variant="hero" onClick={stop}><Square className="size-3" />{t('reader.stop')}</Button>
                : <Button size="sm" variant="hero" onClick={start}><Headphones className="size-4" />{t('reader.listen')}</Button>}
            <label className="flex items-center gap-1">
                <span className="sr-only">Speed</span>
                <select value={rate} onChange={event => setRate(Number(event.target.value))} className="rounded-full border border-border bg-surface px-2 py-1">
                    {RATES.map(value => <option key={value} value={value}>{value}x</option>)}
                </select>
            </label>
            <label className="flex items-center gap-1">
                <span className="sr-only">Sleep timer</span>
                <select value={sleep} onChange={event => setSleep(Number(event.target.value))} className="rounded-full border border-border bg-surface px-2 py-1">
                    {SLEEP_MINUTES.map(value => (
                        <option key={value} value={value}>{value === 0 ? '∞' : `${value}′`}</option>
                    ))}
                </select>
            </label>
        </div>
    )
}
