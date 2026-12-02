import Index from './pages/Index';
import { LangProvider } from './lib/i18n';

const App = () => (
  <LangProvider>
    <Index />
  </LangProvider>
);

export default App;
