import type { Issue, RequestedDestination } from '@/types/issue'
import {
  acceptIssue,
  updateCountdown,
  escalateIssue,
  resolveIssue,
  cancelIssue,
  approveToPublic,
  changeDestination,
  deleteIssueImage,
  completeStep,
  addStep,
  uploadIssueImages,
} from '@/services/issue'
import { compressImage } from '@/utils/imageCompress'

export const actionLabels = {
  accept: 'ยืนยันรับเรื่อง',
  countdown: 'บันทึกเวลา',
  escalate: 'ยืนยันส่งต่อ',
  resolve: 'ยืนยันปิดเรื่อง',
  reject: 'ยืนยันปฏิเสธ',
  destination: 'ยืนยันเปลี่ยนปลายทาง',
  approve: 'อนุมัติและเผยแพร่',
  remove: 'ยืนยันลบรูป',
}
export type CasePanel = keyof typeof actionLabels
export type CaseCommand =
  | { kind: 'accept' | 'countdown'; days: number }
  | { kind: 'escalate' | 'resolve' | 'reject'; reason: string }
  | { kind: 'destination'; destination: RequestedDestination }
  | { kind: 'approve'; choices: string[]; comments: boolean }
  | { kind: 'step'; title: string; detail: string }
  | { kind: 'complete'; stepId: number }
  | { kind: 'progress'; files: File[] }
  | { kind: 'remove'; imageId: string }

export function validDays(days: number) {
  return Number.isInteger(days) && days >= 1 && days <= 365
}

export function validChoices(choices: string[]) {
  return choices.length >= 2 && choices.length <= 10 && new Set(choices).size === choices.length
}

export async function submitCaseCommand(issue: Issue, command: CaseCommand) {
  const { id, requested_destination: boardType } = issue
  switch (command.kind) {
    case 'accept':
      return acceptIssue(id, command.days)
    case 'countdown':
      return updateCountdown(id, command.days)
    case 'step':
      return addStep(id, command.title, command.detail || undefined)
    case 'complete':
      return completeStep(id, command.stepId)
    case 'escalate':
      return escalateIssue(id, command.reason || undefined)
    case 'resolve':
      return resolveIssue(id, command.reason || undefined)
    case 'reject':
      return cancelIssue(id, command.reason)
    case 'destination':
      return changeDestination(id, command.destination)
    case 'progress': {
      const files = await Promise.all(command.files.map((file) => compressImage(file)))
      return uploadIssueImages(id, files, 'progress')
    }
    case 'remove':
      return deleteIssueImage(id, command.imageId)
    case 'approve':
      if (boardType !== 'vote' && boardType !== 'talk') throw new Error('ปลายทางไม่ใช่บอร์ดสาธารณะ')
      return approveToPublic(id, {
        board_type: boardType,
        ...(boardType === 'vote' ? { vote_choices: command.choices } : {}),
        allow_comments: command.comments,
      })
  }
}
