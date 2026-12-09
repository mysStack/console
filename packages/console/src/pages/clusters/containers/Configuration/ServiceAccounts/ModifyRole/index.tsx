/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React from 'react';
import { Icon, roleStore } from '@ks-console/shared';
import styled from 'styled-components';
import { ConfigurationDialog } from '../../../../components/configurationDialog';
import { useQuery } from 'react-query';
import { Form, FormItem, Select, Text, useForm } from '@kubed/components';

import type {
  FormattedRole,
  OriginalServiceAccount,
  FormattedServiceAccount,
} from '@ks-console/shared';

interface EditMemberRoleFormValues {
  metadata: { annotations: { 'iam.kubesphere.io/role'?: string } };
}

interface Props {
  visible: boolean;
  detail: FormattedServiceAccount;
  confirmLoading?: boolean;
  initialValue?: OriginalServiceAccount;
  onOk: (data: EditMemberRoleFormValues) => void;
  onCancel: () => void;
}

const OptionName = styled(Text)`
  font-size: 12px;
  line-height: 1.67;
  font-weight: bold;
  color: #ffffff;
`;

const OptionDescription = styled(Text)`
  font-size: 12px;
  line-height: 1.67;
  color: ${({ theme }) => theme.palette.accents_5};
`;

function ModifyServiceAccountRole({
  initialValue,
  visible,
  confirmLoading,
  onCancel,
  detail,
  onOk,
}: Props) {
  const [form] = useForm<EditMemberRoleFormValues>();
  const handleOk = () => form.submit();
  const { fetchList } = roleStore('roles');

  const { data: roles = [] } = useQuery<FormattedRole[]>(
    ['roles', 'serviceaccount', detail.cluster, detail.namespace],
    async () => {
      const res = await fetchList({
        cluster: detail?.cluster,
        namespace: detail?.namespace,
        limit: -1,
        sortBy: 'createTime',
      } as any);

      return res.data;
    },
  );

  return (
    <ConfigurationDialog
      width={600}
      visible={visible}
      titleIcon={<Icon name="client" size={20} />}
      title={t('CHANGE_ROLE')}
      confirmLoading={confirmLoading}
      onCancel={onCancel}
      okButtonProps={{ shadow: false }}
      onOk={handleOk}
      bodyStyle={{ padding: '20px 20px 8px' }}
    >
      <Form
        form={form}
        initialValues={initialValue}
        onFinish={(data: EditMemberRoleFormValues) => {
          if (
            data.metadata.annotations['iam.kubesphere.io/role'] ===
            initialValue?.metadata.annotations?.['iam.kubesphere.io/role']
          ) {
            onCancel();
          } else {
            onOk(data);
          }
        }}
      >
        <FormItem
          name={['metadata', 'annotations', 'iam.kubesphere.io/role']}
          label={t('PROJECT_ROLE_SI')}
          help={t('SERVICE_ACCOUNT_PROJECT_ROLE_DESC')}
        >
          <Select optionLabelProp="value">
            {roles.map(({ name, description }) => (
              <Select.Option key={name} value={name}>
                <OptionName>{name}</OptionName>
                <OptionDescription>{description ? t(description) : ''}</OptionDescription>
              </Select.Option>
            ))}
          </Select>
        </FormItem>
      </Form>
    </ConfigurationDialog>
  );
}

export default ModifyServiceAccountRole;
