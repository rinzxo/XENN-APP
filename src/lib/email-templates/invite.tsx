import * as React from 'react'
import { Button } from '@react-email/components'
import { AuthEmailLayout } from './auth-layout'

interface Props { siteName: string; siteUrl: string; confirmationUrl: string }
export const InviteEmail = ({ confirmationUrl }: Props) => (
  <AuthEmailLayout title="Undangan Akun Xensyisme" description="Kamu diundang untuk membuat akun Xensyisme. Terima undangan berikut jika kamu mengenal pengirimnya.">
    <Button href={confirmationUrl} style={{ backgroundColor: '#3DBE9A', color: '#17191c', borderRadius: '8px', padding: '14px 22px', fontWeight: 'bold' }}>Terima Undangan</Button>
  </AuthEmailLayout>
)
export default InviteEmail
