import { ImageResponse } from 'next/og'
import { MEDCESS_COLORS, MEDCESS_ECG } from '@/lib/brandTheme'

export const size = { width: 32, height: 32 }
export const contentType = 'image/png'

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: MEDCESS_COLORS.white,
        }}
      >
        <svg width="28" height="28" viewBox={MEDCESS_ECG.viewBox} fill="none">
          <defs>
            <linearGradient id="ecg" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={MEDCESS_COLORS.cyan} />
              <stop offset="45%" stopColor={MEDCESS_COLORS.bright} />
              <stop offset="100%" stopColor={MEDCESS_COLORS.royal} />
            </linearGradient>
          </defs>
          <path
            d={MEDCESS_ECG.path}
            stroke="url(#ecg)"
            strokeWidth={MEDCESS_ECG.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    ),
    size
  )
}
