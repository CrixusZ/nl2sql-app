import { PlusIcon } from '@heroicons/react/24/outline'

import { useConversationStore } from '../../stores/conversationStore'
import { showToast } from '../../stores/toastStore'

export function NewChatButton() {
  const createConversation = useConversationStore((s) => s.createConversation)

  return (
    <button
      type="button"
      onClick={() => {
        void createConversation()
          .then(() => showToast('已创建新对话', 'success', 2600))
          .catch((e) => {
            showToast(e instanceof Error ? e.message : '新建会话失败', 'error')
          })
      }}
      className="flex w-full items-center justify-center gap-2 rounded-lg bg-violet-600 px-3 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-violet-500 active:scale-[0.99]"
    >
      <PlusIcon className="h-5 w-5" />
      新建对话
    </button>
  )
}
