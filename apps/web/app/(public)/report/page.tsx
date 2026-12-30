import type { Metadata } from 'next'
import { ReportForm } from '@/components/report-form'
import { Main } from '@/components/shell'

export const metadata: Metadata = { title: 'Report misuse' }
export default function Page() { return <Main width="form"><ReportForm /></Main> }
