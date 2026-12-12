import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { APP_NAME } from '@/lib/branding'
import { MEDCESS_COLORS } from '@/lib/brandTheme'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default async function AppleIcon() {
  const logo = await readFile(join(process.cwd(), 'public/brand/medcess-logo.png'))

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
          borderRadius: 36,
        }}
      >
        {/* ImageResponse requires a native image with the asset embedded. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`data:image/png;base64,${logo.toString('base64')}`}
          width={136}
          height={109}
          style={{ objectFit: 'contain' }}
          alt={APP_NAME}
        />
      </div>
    ),
    size
  )
}
