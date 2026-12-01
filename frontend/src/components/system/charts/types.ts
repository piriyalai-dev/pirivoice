/** ประเภท dataset/threshold ของกราฟ monitoring (แยกไฟล์เพราะ `<script setup>` export ไม่ได้) */
export interface MonitorDataset {
  label: string
  data: Array<number | null>
  color: string
  /** ใส่ = ระบายใต้เส้นด้วยสีนี้ (stacked area) */
  fillColor?: string
  dashed?: boolean
  yAxisID?: 'y' | 'y1'
}

export interface MonitorThreshold {
  value: number
  label?: string
}
