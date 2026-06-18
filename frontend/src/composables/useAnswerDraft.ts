/**
 * 答题草稿持久化能力。
 *
 * :Project: adaptive-edu
 * :File: useAnswerDraft.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { computed, ref, watch, type Ref } from 'vue'

export type AnswerDraftValue = string | number | boolean | Array<string | number | boolean> | null

export interface AnswerDraftIdentity {
  scope: string
  userId: number | string | null | undefined
  courseId: number | string | null | undefined
  assessmentId: number | string | null | undefined
}

export interface AnswerDraftPayload {
  answers: AnswerDraftValue[]
  currentIndex: number
  markedQuestionIds: Array<number | string>
  updatedAt: number
}

export interface UseAnswerDraftOptions {
  identity: Ref<AnswerDraftIdentity>
  answers: Ref<AnswerDraftValue[]>
  currentIndex: Ref<number>
  markedQuestionIds?: Ref<Array<number | string>>
  storage?: Storage
}

export interface UseAnswerDraftReturn {
  draftKey: Readonly<Ref<string>>
  hasDraft: Readonly<Ref<boolean>>
  latestDraft: Readonly<Ref<AnswerDraftPayload | null>>
  enableAutosave: () => void
  loadDraft: () => AnswerDraftPayload | null
  restoreDraft: (draft?: AnswerDraftPayload | null) => boolean
  saveDraft: () => void
  clearDraft: () => void
}

const DRAFT_PREFIX = 'adaptiveedu_answer_draft'

/**
 * 把 key 片段转成稳定且可读的存储维度。
 *
 * :param value: 原始片段。
 * :returns: localStorage key 安全片段。
 */
function normalizeKeyPart(value: number | string | null | undefined): string {
  const normalizedValue = String(value ?? 'global').trim()
  return normalizedValue.length > 0 ? encodeURIComponent(normalizedValue) : 'global'
}

/**
 * 读取草稿 JSON，解析失败时返回 null。
 *
 * :param storage: 浏览器存储对象。
 * :param key: 草稿 key。
 * :returns: 草稿内容。
 */
function readDraft(
  storage: Storage | undefined,
  key: string
): AnswerDraftPayload | null {
  if (!storage || !key) return null

  try {
    const rawDraft = storage.getItem(key)
    if (!rawDraft) return null
    const parsedDraft = JSON.parse(rawDraft) as Partial<AnswerDraftPayload>
    if (!Array.isArray(parsedDraft.answers)) return null
    return {
      answers: parsedDraft.answers,
      currentIndex: Number(parsedDraft.currentIndex || 0),
      markedQuestionIds: Array.isArray(parsedDraft.markedQuestionIds) ? parsedDraft.markedQuestionIds : [],
      updatedAt: Number(parsedDraft.updatedAt || 0)
    }
  } catch {
    return null
  }
}

/**
 * 构造答题草稿持久化状态。
 *
 * :param options: 草稿身份、答案与当前位置。
 * :returns: 草稿读写与恢复方法。
 */
export function useAnswerDraft(
  options: UseAnswerDraftOptions
): UseAnswerDraftReturn {
  const isAutosaveEnabled = ref(false)
  const storage = options.storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)

  const draftKey = computed(() => {
    const identity = options.identity.value
    return [
      DRAFT_PREFIX,
      normalizeKeyPart(identity.scope),
      normalizeKeyPart(identity.userId),
      normalizeKeyPart(identity.courseId),
      normalizeKeyPart(identity.assessmentId)
    ].join(':')
  })

  const latestDraft = ref<AnswerDraftPayload | null>(null)
  const hasDraft = computed(() => Boolean(latestDraft.value && latestDraft.value.answers.length > 0))

  /**
   * 读取当前 key 的草稿。
   *
   * :returns: 草稿内容。
   */
  function loadDraft(): AnswerDraftPayload | null {
    latestDraft.value = readDraft(storage, draftKey.value)
    return latestDraft.value
  }

  /**
   * 保存当前作答状态。
   *
   * :returns: 无返回值。
   */
  function saveDraft(): void {
    if (!storage || !draftKey.value || !isAutosaveEnabled.value) return

    const payload: AnswerDraftPayload = {
      answers: options.answers.value,
      currentIndex: options.currentIndex.value,
      markedQuestionIds: options.markedQuestionIds?.value ?? [],
      updatedAt: Date.now()
    }
    storage.setItem(draftKey.value, JSON.stringify(payload))
    latestDraft.value = payload
  }

  /**
   * 恢复草稿到绑定状态。
   *
   * :param draft: 指定草稿；为空时读取当前 key。
   * :returns: 是否恢复成功。
   */
  function restoreDraft(draft: AnswerDraftPayload | null = latestDraft.value): boolean {
    const resolvedDraft = draft ?? loadDraft()
    if (!resolvedDraft) return false

    options.answers.value = [...resolvedDraft.answers]
    options.currentIndex.value = Math.max(0, resolvedDraft.currentIndex || 0)
    if (options.markedQuestionIds) {
      options.markedQuestionIds.value = [...resolvedDraft.markedQuestionIds]
    }
    latestDraft.value = resolvedDraft
    return true
  }

  /**
   * 清理当前 key 的草稿。
   *
   * :returns: 无返回值。
   */
  function clearDraft(): void {
    storage?.removeItem(draftKey.value)
    latestDraft.value = null
  }

  /**
   * 开启自动保存。页面完成恢复/放弃旧草稿后再调用，避免空答案覆盖旧草稿。
   *
   * :returns: 无返回值。
   */
  function enableAutosave(): void {
    if (isAutosaveEnabled.value) return
    isAutosaveEnabled.value = true
  }

  watch(
    [
      options.answers,
      options.currentIndex,
      () => options.markedQuestionIds?.value ?? [],
      draftKey
    ],
    saveDraft,
    { deep: true }
  )

  watch(draftKey, () => {
    loadDraft()
  }, { immediate: true })

  return {
    draftKey,
    hasDraft,
    latestDraft,
    enableAutosave,
    loadDraft,
    restoreDraft,
    saveDraft,
    clearDraft
  }
}
