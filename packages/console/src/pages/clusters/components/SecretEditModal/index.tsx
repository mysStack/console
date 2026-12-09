/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { useEffect, useState, useRef } from 'react';
import { Pen } from '@kubed/icons';
import styled from 'styled-components';
import { useCacheStore as useStore } from '@ks-console/shared';
import { useForm, ActionConfirm } from '@kubed/components';

import { OriginalSecret, FormattedSecret } from '@ks-console/shared';

import { ConfigurationDialog } from '../configurationDialog';
import SecretSettings from '../SecretSettings';
import RegistryEditModal from './RegistryEditModal';

const StyledModal = styled(ConfigurationDialog)`
  .kubed-modal-footer {
    background: #f9fbfd;
  }
  .kubed-modal-body {
    padding: 20px;

    form {
      padding: 0;
    }

    & > div {
      position: unset;
      padding: 0;
      margin: 0;
    }
  }
`;

interface Props {
  detail: FormattedSecret;
  visible: boolean;
  onOk: (data: OriginalSecret, opened: FormattedSecret) => void;
  onCancel?: () => void;
  isSubmitting?: boolean;
  onRegistrySaved: () => void;
  disableSelect?: boolean;
  isFederated?: boolean;
  cluster?: string;
}

export interface SecretSettingRef {
  hideDataForm: Function;
  dataFormRef: any;
}

function SecretEditModal({
  detail,
  visible,
  onOk,
  onCancel,
  isSubmitting,
  disableSelect,
  isFederated,
  cluster,
}: Props) {
  const [secretForm] = useForm();
  const opened = useRef(detail).current;
  const [formTemplate, setFormTemplate] = useState<OriginalSecret>(detail._originData);
  const [secretChanged, setSecretChanged] = useStore<boolean>('secretChanged', false);
  const secretSettingRef = useRef<SecretSettingRef>(null);

  const handleCancel = () => {
    setSecretChanged(false);
    secretSettingRef?.current?.hideDataForm();
    secretForm.resetFields();
  };

  const getFormTemplate = () => {
    const originData = detail._originData;
    return { ...originData };
  };

  useEffect(() => {
    setFormTemplate(getFormTemplate());
  }, []);

  const handleOk = () => {
    secretForm.validateFields().then((data: any) => {
      if (data) {
        const fixedFields =
          detail.type === 'kubernetes.io/tls' || detail.type === 'kubernetes.io/basic-auth';
        onOk(
          fixedFields ? { ...data, data: { ...opened._originData.data, ...data.data } } : data,
          opened,
        );
        secretForm.submit();
      }
    });
  };

  const handleSubmit = () => {
    secretSettingRef?.current?.dataFormRef?.current?.handleSubmit();

    setSecretChanged(false);
  };

  const handleCancelModal = () => {
    setSecretChanged(false);
    if (onCancel) {
      onCancel();
    }
  };

  return (
    <StyledModal
      width={960}
      title={t('EDIT_SETTINGS')}
      titleIcon={<Pen size={20} />}
      onOk={handleOk}
      okText={t('CONFIGURATION_DIALOG_OK')}
      onCancel={handleCancelModal}
      visible={visible}
      okButtonProps={{ disabled: !!secretChanged }}
      isSubmitting={isSubmitting}
    >
      <SecretSettings
        ref={secretSettingRef}
        form={secretForm}
        formTemplate={formTemplate}
        isFederated={isFederated}
        cluster={cluster}
        mode="edit"
        disableSelect={disableSelect}
        onOk={onOk}
      />
      <ActionConfirm visible={secretChanged} onOk={handleSubmit} onCancel={handleCancel} />
    </StyledModal>
  );
}

export default function SecretSettingsModal(props: Props) {
  if (
    props.detail.type === 'kubernetes.io/dockerconfigjson' &&
    !props.isFederated &&
    !props.detail.isFedManaged &&
    props.cluster
  ) {
    return (
      <RegistryEditModal
        detail={props.detail}
        cluster={props.cluster}
        onCancel={props.onCancel}
        onSaved={props.onRegistrySaved}
      />
    );
  }
  return <SecretEditModal {...props} />;
}
