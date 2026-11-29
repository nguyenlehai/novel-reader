import { Minus, Plus } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { market } from '~/lib/market'
import { AUTO_THEME_ID, clampFontSize, clampLineHeight, READER_THEMES, useReaderPrefs } from '~/lib/reader-prefs'
import { cn } from '~/lib/utils'

const LABELS = market.id === 'vn'
    ? { font: 'Phông chữ', size: 'Cỡ chữ', spacing: 'Giãn dòng', bg: 'Màu nền', width: 'Độ rộng', serif: 'Có chân', sans: 'Không chân', narrow: 'Hẹp', wide: 'Rộng' }
    : { font: 'Font', size: 'Text size', spacing: 'Line spacing', bg: 'Background', width: 'Width', serif: 'Serif', sans: 'Sans', narrow: 'Narrow', wide: 'Wide' }

function Stepper({ label, value, onMinus, onPlus }: { label: string, value: string, onMinus: () => void, onPlus: () => void }) {
    return (
        <div className="flex items-center justify-between gap-3">
            <span className="text-sm">{label}</span>
            <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" onClick={onMinus} aria-label={`${label} -`}><Minus className="size-4" /></Button>
                <span className="w-12 text-center text-sm tabular-nums">{value}</span>
                <Button variant="outline" size="icon" onClick={onPlus} aria-label={`${label} +`}><Plus className="size-4" /></Button>
            </div>
        </div>
    )
}

function Toggle<T extends string>({ label, value, options, onChange }: {
    label: string
    value: T
    options: { value: T, label: string }[]
    onChange: (value: T) => void
}) {
    return (
        <div className="flex items-center justify-between gap-3">
            <span className="text-sm">{label}</span>
            <div className="flex gap-1 rounded-full bg-surface-2 p-1">
                {options.map(option => (
                    <button
                        key={option.value}
                        type="button"
                        aria-pressed={value === option.value}
                        onClick={() => onChange(option.value)}
                        className={cn('rounded-full px-3 py-1 text-sm', value === option.value && 'bg-hero text-hero-ink')}
                    >
                        {option.label}
                    </button>
                ))}
            </div>
        </div>
    )
}

export function ReaderSettings() {
    const prefs = useReaderPrefs()
    return (
        <div className="flex flex-col gap-5 pb-2 font-sans">
            <Toggle
                label={LABELS.font}
                value={prefs.fontFamily}
                options={[{ value: 'serif', label: LABELS.serif }, { value: 'sans', label: LABELS.sans }]}
                onChange={fontFamily => prefs.update({ fontFamily })}
            />
            <Stepper
                label={LABELS.size}
                value={`${prefs.fontSize}px`}
                onMinus={() => prefs.update({ fontSize: clampFontSize(prefs.fontSize - 1) })}
                onPlus={() => prefs.update({ fontSize: clampFontSize(prefs.fontSize + 1) })}
            />
            <Stepper
                label={LABELS.spacing}
                value={prefs.lineHeight.toFixed(1)}
                onMinus={() => prefs.update({ lineHeight: clampLineHeight(prefs.lineHeight - 0.1) })}
                onPlus={() => prefs.update({ lineHeight: clampLineHeight(prefs.lineHeight + 0.1) })}
            />
            <Toggle
                label={LABELS.width}
                value={prefs.width}
                options={[{ value: 'narrow', label: LABELS.narrow }, { value: 'wide', label: LABELS.wide }]}
                onChange={width => prefs.update({ width })}
            />
            <div className="flex flex-col gap-2">
                <span className="text-sm">{LABELS.bg}</span>
                <div className="grid grid-cols-5 gap-2">
                    <button
                        type="button"
                        aria-pressed={prefs.themeId === AUTO_THEME_ID}
                        onClick={() => prefs.update({ themeId: AUTO_THEME_ID })}
                        className={cn('col-span-5 h-9 rounded-lg border-2 bg-surface text-sm text-ink', prefs.themeId === AUTO_THEME_ID ? 'border-action' : 'border-border')}
                    >
                        {market.id === 'vn' ? 'Tự động theo sáng/tối' : 'Auto (match light/dark)'}
                    </button>
                    {READER_THEMES.map(theme => (
                        <button
                            key={theme.id}
                            type="button"
                            title={theme.label}
                            aria-label={theme.label}
                            aria-pressed={prefs.themeId === theme.id}
                            onClick={() => prefs.update({ themeId: theme.id })}
                            className={cn('h-9 rounded-lg border-2', prefs.themeId === theme.id ? 'border-action' : 'border-border')}
                            style={{ background: theme.bg, color: theme.ink }}
                        >
                            Aa
                        </button>
                    ))}
                </div>
            </div>
        </div>
    )
}
