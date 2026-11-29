import type { PublicEnv } from './public-env'

export type TrackEvent = 'ViewContent' | 'Lead' | 'CompleteRegistration' | 'InitiateCheckout' | 'Purchase' | 'ReadChapter'

export type TrackParams = {
    contentId?: string
    value?: number
    currency?: string
    eventId?: string
}

type TrackingWindow = Window & {
    fbq?: (...args: unknown[]) => void
    ttq?: { track: (event: string, params?: Record<string, unknown>) => void }
    gtag?: (...args: unknown[]) => void
}

const TIKTOK_EVENT: Record<TrackEvent, string> = {
    ViewContent: 'ViewContent',
    Lead: 'SubmitForm',
    CompleteRegistration: 'CompleteRegistration',
    InitiateCheckout: 'InitiateCheckout',
    Purchase: 'CompletePayment',
    ReadChapter: 'ClickButton',
}

/** Fires the same funnel event to Meta Pixel, TikTok Pixel and GA4 when they are loaded. */
export function track(event: TrackEvent, params: TrackParams = {}): void {
    if (typeof window === 'undefined') {
        return
    }
    const tracker = window as TrackingWindow
    const payload = {
        content_ids: params.contentId ? [params.contentId] : undefined,
        value: params.value,
        currency: params.currency,
    }
    try {
        if (event === 'ReadChapter') {
            tracker.fbq?.('trackCustom', event, payload, { eventID: params.eventId })
        }
        else {
            tracker.fbq?.('track', event, payload, { eventID: params.eventId })
        }
        tracker.ttq?.track(TIKTOK_EVENT[event], payload)
        tracker.gtag?.('event', event, payload)
    }
    catch (error: unknown) {
        console.warn('tracking failed', error)
    }
}

/** Inline bootstrap snippets for the configured pixels (rendered in <head> by the root route). */
export function trackingSnippets(env: PublicEnv): string[] {
    const snippets: string[] = []
    if (env.metaPixelId) {
        snippets.push(`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(env.metaPixelId)});fbq('track','PageView');`)
    }
    if (env.tiktokPixelId) {
        snippets.push(`!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;var o=d.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load(${JSON.stringify(env.tiktokPixelId)});ttq.page()}(window,document,'ttq');`)
    }
    if (env.ga4Id) {
        snippets.push(`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}window.gtag=gtag;gtag('js',new Date());gtag('config',${JSON.stringify(env.ga4Id)});`)
    }
    return snippets
}
