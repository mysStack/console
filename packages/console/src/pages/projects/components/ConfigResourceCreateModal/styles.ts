import styled from 'styled-components';
import { ConfigurationDialog } from '../../../clusters/components/configurationDialog';

export const CreateModal = styled(ConfigurationDialog)`
  padding-bottom: 0;

  .kubed-modal-title > div {
    display: flex;
    align-items: center;
  }

  .kubed-modal-footer {
    padding: 12px 20px;
    background: #f9fbfd;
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
  /* Short steps share a baseline. Longer forms grow up to the available viewport. */
  min-height: min(500px, calc(100vh - 222px));
  max-height: calc(100vh - 222px);
  min-height: min(500px, calc(100dvh - 222px));
  max-height: calc(100dvh - 222px);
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
  margin-bottom: 12px;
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

export const StandardFieldWidth = styled.div`
  & + &,
  & + .wrapper,
  & + .registry-fields {
    margin-top: 12px;
  }

  .control textarea[name='kubesphere.io/description'] {
    resize: vertical;
    min-height: 52px;
  }

  .control:has(textarea[name='kubesphere.io/description']) .desc {
    margin-top: 10px;
  }

  .control > :first-child {
    width: 100%;
    max-width: 455px;
  }
`;

export const PasswordValidation = styled.div`
  display: flex;
  .input-wrapper {
    flex: 1;
    min-width: 0;
    border-radius: 4px 0 0 4px;
  }
  button {
    border-radius: 0 4px 4px 0;
    margin-left: -1px;
  }
`;

export const DefaultRegistryOption = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px 16px;
  border: 1px solid #ccd3db;
  border-radius: 4px;
  margin: 4px 0 20px;
  label {
    font-weight: 600;
  }
  .desc {
    margin-top: 4px;
    line-height: 20px;
  }
`;
