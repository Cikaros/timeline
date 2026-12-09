// src/components/note-popup.js
import { showConfirm } from './prompt-modal.js'
import { showToast } from '../utils/ui.js'
import { MEETING_CATEGORIES } from '../utils/constants.js'
import {
  findMeetingByCategory,
  categoryLabels
} from '../calendar/day-meetings.js'

// 记录当前弹窗的 keydown 处理器，确保替换时能清理
let currentKeyDownHandler = null

function cleanupExistingPopup() {
  const existingOverlay = document.getElementById('calendar-note-modal')
  if (!existingOverlay) return

  // 移除旧弹窗的 keydown 监听器
  if (currentKeyDownHandler) {
    document.removeEventListener('keydown', currentKeyDownHandler)
    currentKeyDownHandler = null
  }
  existingOverlay.remove()
}

function normalizeMeetings(meetings) {
  if (Array.isArray(meetings)) return meetings.filter(Boolean)
  return meetings ? [meetings] : []
}

/**
 * 显示备注编辑弹窗
 *
 * 同一天可能存在多个分类的记录，因此这里接收当天的全部记录，
 * 通过分类下拉框在记录之间切换：选中已有分类即编辑该记录，
 * 选中空分类则新建一条记录。
 */
export function showNotePopup(dateStr, meetings, onSave, onDelete) {
  // 清理已存在的弹窗（包括其 keydown 监听器）
  cleanupExistingPopup()

  const dayMeetings = normalizeMeetings(meetings)
  const usedCategories = new Set(dayMeetings.map(meeting => meeting.category || 'meetings'))

  const overlay = document.createElement('div')
  overlay.id = 'calendar-note-modal'
  overlay.className = 'modal-overlay'

  const inner = document.createElement('div')
  inner.className = 'modal-inner'

  // 标题
  const header = document.createElement('div')
  header.className = 'modal-title'
  header.textContent = dateStr
  inner.appendChild(header)

  // 同一天多条记录时提示可切换分类
  if (dayMeetings.length > 1) {
    const hint = document.createElement('div')
    hint.className = 'modal-hint'
    hint.textContent = `当日有 ${dayMeetings.length} 条记录（${categoryLabels(dayMeetings).join('、')}），切换分类可分别编辑`
    inner.appendChild(hint)
  }

  // 分类选择器：已有记录的分类会标注出来
  const categoryLabel = document.createElement('label')
  categoryLabel.className = 'modal-label'
  categoryLabel.textContent = '分类'
  inner.appendChild(categoryLabel)

  const categorySelect = document.createElement('select')
  categorySelect.className = 'modal-select'
  MEETING_CATEGORIES.forEach((category) => {
    const option = document.createElement('option')
    option.value = category.id
    option.textContent = usedCategories.has(category.id)
      ? `${category.name}（已记录）`
      : category.name
    categorySelect.appendChild(option)
  })
  categorySelect.value = dayMeetings[0]?.category || 'meetings'
  inner.appendChild(categorySelect)

  // 备注输入框
  const textarea = document.createElement('textarea')
  textarea.rows = 4
  textarea.className = 'modal-textarea'
  textarea.placeholder = '备注（可选）'
  inner.appendChild(textarea)

  // 按钮容器
  const btnWrap = document.createElement('div')
  btnWrap.className = 'modal-actions'

  // 删除按钮（当前分类没有记录时隐藏）
  const deleteBtn = document.createElement('button')
  deleteBtn.className = 'btn ghost'
  deleteBtn.textContent = '删除'
  btnWrap.appendChild(deleteBtn)

  // 取消按钮
  const cancelBtn = document.createElement('button')
  cancelBtn.className = 'btn ghost'
  cancelBtn.textContent = '取消'

  // 保存按钮
  const saveBtn = document.createElement('button')
  saveBtn.className = 'btn'
  saveBtn.textContent = '保存'

  btnWrap.appendChild(cancelBtn)
  btnWrap.appendChild(saveBtn)
  inner.appendChild(btnWrap)
  overlay.appendChild(inner)
  document.body.appendChild(overlay)

  // 当前分类对应的已有记录（null 表示将新建）
  function currentMeeting() {
    return findMeetingByCategory(dayMeetings, categorySelect.value)
  }

  // 切换分类时同步备注内容与删除按钮
  function syncFromCategory() {
    const meeting = currentMeeting()
    textarea.value = meeting?.note || ''
    deleteBtn.hidden = !meeting
    textarea.placeholder = meeting ? '备注（可选）' : '备注（可选，填写后才会创建记录）'
  }

  syncFromCategory()
  categorySelect.addEventListener('change', syncFromCategory)

  // 自动聚焦输入框
  textarea.focus()

  // 关闭函数
  function close() {
    overlay.remove()
    if (currentKeyDownHandler) {
      document.removeEventListener('keydown', currentKeyDownHandler)
      currentKeyDownHandler = null
    }
  }

  // 键盘事件处理
  function handleKeyDown(e) {
    if (e.key === 'Escape') close()
  }
  currentKeyDownHandler = handleKeyDown
  document.addEventListener('keydown', handleKeyDown)

  // 删除：删除当前分类对应的记录
  deleteBtn.addEventListener('click', async () => {
    const meeting = currentMeeting()
    if (!meeting) return
    const confirmed = await showConfirm('确认删除该记录？')
    if (!confirmed) return
    try {
      await onDelete(meeting.id)
      showToast('已删除')
      close()
    } catch (e) {
      showToast(e?.message || '删除失败', 'error')
    }
  })

  // 保存：等待异步操作完成后再关闭
  saveBtn.addEventListener('click', async () => {
    const note = textarea.value.trim()
    const category = categorySelect.value
    const meeting = currentMeeting()

    if (!meeting && !note) {
      close()
      return
    }

    saveBtn.disabled = true
    saveBtn.textContent = '保存中...'
    try {
      await onSave({ note, category, meeting })
      close()
    } catch (e) {
      saveBtn.disabled = false
      saveBtn.textContent = '保存'
      showToast(e?.message || '保存失败', 'error')
    }
  })

  cancelBtn.addEventListener('click', close)
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) close()
  })
}