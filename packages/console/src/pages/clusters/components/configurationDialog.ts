import styled from 'styled-components';
import { Modal } from '@kubed/components';

export const ConfigurationDialog = styled(Modal)`
  .kubed-modal-close:not(:focus-visible),
  .kubed-modal-footer button:not(:focus-visible) {
    box-shadow: none;
  }

  .kubed-modal-footer button {
    min-width: 72px;
    padding-inline: 23px;
  }

  .form-item-wrapper > div > label {
    height: 20px;
    margin-bottom: 4px;
  }

  .item .icon > svg {
    display: block;
  }
`;
