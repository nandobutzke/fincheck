import { useContext } from 'react';
import { AskFincheckContext } from './askFincheckState';

export function useAskFincheck() {
  const value = useContext(AskFincheckContext);
  if (!value) {
    throw new Error('useAskFincheck must be used within AskFincheckProvider');
  }
  return value;
}
