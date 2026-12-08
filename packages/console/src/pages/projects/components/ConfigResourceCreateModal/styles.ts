import styled from 'styled-components';
import { Modal } from '@kubed/components';

export const CreateModal = styled(Modal)`
  padding-bottom: 0;

  .kubed-modal-footer {
    padding: 12px 20px;
  }
  .steps-content {
    padding: 0;
  }
  .steps-tab {
    overflow-x: auto;
  }
`;

export const HeaderAction = styled.div`
  position: absolute;
  top: 50%;
  right: 32px;
  transform: translateY(-50%);
`;

export const FormPane = styled.div`
  /* Keep the footer in place between steps and let long forms scroll. */
  height: min(500px, calc(100vh - 222px));
  height: min(500px, calc(100dvh - 222px));
  box-sizing: border-box;
  overflow: auto;
  padding: 20px 20px 48px;

  .desc {
    color: ${({ theme }) => theme.palette.accents_5};
  }
`;

export const IdentityFields = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
  margin-bottom: 16px;
  & > .wrapper + .wrapper {
    margin-top: 0;
  }
  .input-wrapper {
    width: 100%;
  }
  @media (max-width: 600px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
`;

export const DescriptionField = styled.div`
  .control > :first-child {
    width: 100%;
    max-width: 455px;
  }
`;
