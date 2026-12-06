import PageContainer from '@/components/layout/page-container';
import { AiChatDemo } from '@/features/ai-chat/components/ai-chat-demo';

export const metadata = {
  title: 'Dashboard: AI Chat'
};

export default function Page() {
  return (
    <PageContainer
      pageTitle='AI Chat'
      pageDescription='Scripted streaming chat demo powered by useChat.'
    >
      <div className='relative min-h-[32rem] flex-1'>
        <AiChatDemo />
      </div>
    </PageContainer>
  );
}
