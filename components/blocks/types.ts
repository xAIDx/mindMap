import type { Block } from '../../db/blocks';

export type InnerProps = {
  block: Block;
  autoFocus?: boolean;
  onChange: (data: unknown) => void;
  onFocus?: () => void;
};
