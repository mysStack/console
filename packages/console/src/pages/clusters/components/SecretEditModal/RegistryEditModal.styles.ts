import styled from 'styled-components';
import { Modal } from '@kubed/components';
import {
  IdentityFields,
  PasswordValidation,
} from '../../../projects/components/ConfigResourceCreateModal/styles';

export const RegistryModal = styled(Modal)`
  .kubed-modal-body {
    padding: 20px;
    max-height: calc(100dvh - 158px);
    overflow: auto;

    > .wrapper:last-child {
      margin-bottom: 0;
    }
    .item .icon > svg {
      display: block;
    }
  }

  .kubed-modal-close {
    box-shadow: none;
  }

  .kubed-modal-footer {
    background: #f9fbfd;

    button {
      min-width: 72px;
    }
  }
`;

export const RegistryForm = styled.div`
  margin-bottom: 12px;

  > .wrapper {
    margin-bottom: 8px;
  }

  .type-select {
    width: 100%;
    max-width: 455px;
    opacity: 0.55;
    .kubed-select-selector {
      background-color: #eff4f9;
    }
  }

  .desc {
    color: #79879c;
  }

  ${IdentityFields} {
    row-gap: 4px;
    margin-bottom: 14px;
    .input-wrapper {
      height: 32px;
    }
    button {
      min-width: 72px;
    }
  }

  ${PasswordValidation} {
    min-width: 0;
  }
`;
