'use client';

import { useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from '@/lib/toast';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from '@/components/ui/sheet';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { Icons } from '@/components/icons';
import { TextField } from '@/components/forms/fields/text-field';
import { TextareaField } from '@/components/forms/fields/textarea-field';
import { SelectField } from '@/components/forms/fields/select-field';
import { SliderField } from '@/components/forms/fields/slider-field';
import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader,
  brandCtaClass,
  quietActionClass
} from '@/components/survai-panel';

const sheetFormSchema = z.object({
  name: z.string().min(2, 'Product name must be at least 2 characters'),
  category: z.string().min(1, 'Please select a category'),
  price: z.number({ error: 'Price is required' }).min(0.01, 'Price must be greater than 0'),
  description: z.string().min(10, 'Description must be at least 10 characters')
});

const dialogFormSchema = z.object({
  rating: z.number().min(0).max(10),
  feedback: z.string().min(5, 'Feedback must be at least 5 characters')
});

type SheetFormValues = z.infer<typeof sheetFormSchema>;
type DialogFormValues = z.infer<typeof dialogFormSchema>;

const categoryOptions = [
  { value: 'beauty', label: 'Beauty Products' },
  { value: 'electronics', label: 'Electronics' },
  { value: 'home', label: 'Home & Garden' },
  { value: 'sports', label: 'Sports & Outdoors' }
];

function SheetFormSection() {
  const [open, setOpen] = useState(false);

  const form = useForm({
    resolver: zodResolver(sheetFormSchema),
    defaultValues: {
      name: '',
      category: '',
      price: undefined as unknown as number,
      description: ''
    }
  });

  function onSubmit(value: SheetFormValues) {
    toast.success('Product created successfully!', {
      description: `${value.name} has been added.`
    });
    setOpen(false);
    form.reset();
  }

  return (
    <SurvaiPanel>
      <SurvaiPanelHeader
        title='Sheet Form'
        subtitle='A product creation form inside a Sheet. The submit button lives in the SheetFooter, outside the form element, connected via the HTML form attribute.'
      />
      <SurvaiPanelBody>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger render={<Button className={brandCtaClass} />}>
            <Icons.add className='mr-2 h-4 w-4' />
            Add Product
          </SheetTrigger>
          <SheetContent className='flex flex-col'>
            <SheetHeader>
              <SheetTitle>New Product</SheetTitle>
              <SheetDescription>
                Fill in the details below to create a new product.
              </SheetDescription>
            </SheetHeader>

            <FormProvider {...form}>
              <form
                id='sheet-form-id'
                className='space-y-4 p-4 md:p-4'
                onSubmit={form.handleSubmit(onSubmit)}
              >
                <FieldGroup>
                  <TextField
                    name='name'
                    label='Product Name'
                    required
                    placeholder='Enter product name'
                  />
                  <SelectField
                    name='category'
                    label='Category'
                    required
                    options={categoryOptions}
                    placeholder='Select a category'
                  />
                  <TextField
                    name='price'
                    label='Price'
                    required
                    type='number'
                    min={0}
                    step='0.01'
                    placeholder='0.00'
                  />
                  <TextareaField
                    name='description'
                    label='Description'
                    required
                    placeholder='Enter product description'
                    maxLength={500}
                    rows={4}
                  />
                </FieldGroup>
              </form>
            </FormProvider>

            <SheetFooter className='pt-4'>
              <Button type='button' variant='outline' onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type='submit' form='sheet-form-id'>
                Create Product
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </SurvaiPanelBody>
    </SurvaiPanel>
  );
}

function DialogFormSection() {
  const [open, setOpen] = useState(false);

  const form = useForm<DialogFormValues>({
    resolver: zodResolver(dialogFormSchema),
    defaultValues: {
      rating: 5,
      feedback: ''
    }
  });

  function onSubmit(value: DialogFormValues) {
    toast.success('Feedback submitted!', {
      description: `Rating: ${value.rating}/10. Thank you!`
    });
    setOpen(false);
    form.reset();
  }

  return (
    <SurvaiPanel>
      <SurvaiPanelHeader
        title='Dialog Form'
        subtitle='A quick feedback form inside a Dialog with the submit button in the DialogFooter.'
      />
      <SurvaiPanelBody>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger render={<Button variant='outline' className={quietActionClass} />}>
            <Icons.send className='mr-2 h-4 w-4' />
            Send Feedback
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Quick Feedback</DialogTitle>
              <DialogDescription>Rate your experience and leave a comment.</DialogDescription>
            </DialogHeader>

            <FormProvider {...form}>
              <form
                id='dialog-form-id'
                className='space-y-4 py-2'
                onSubmit={form.handleSubmit(onSubmit)}
              >
                <FieldGroup>
                  <SliderField
                    name='rating'
                    label='Rating'
                    description='Rate your experience (0-10)'
                    min={0}
                    max={10}
                    step={1}
                  />
                  <TextareaField
                    name='feedback'
                    label='Feedback'
                    required
                    placeholder='Tell us what you think...'
                    maxLength={300}
                    rows={3}
                  />
                </FieldGroup>
              </form>
            </FormProvider>

            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type='submit' form='dialog-form-id'>
                Submit Feedback
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </SurvaiPanelBody>
    </SurvaiPanel>
  );
}

function ToastDemoSection() {
  return (
    <SurvaiPanel className='md:col-span-2'>
      <SurvaiPanelHeader
        title='Toast Notifications'
        subtitle='Trigger different toast variants to preview notification styles.'
      />
      <SurvaiPanelBody className='flex flex-wrap gap-2'>
        <Button
          variant='outline'
          className={quietActionClass}
          onClick={() => toast('Default toast notification')}
        >
          Default
        </Button>
        <Button
          variant='outline'
          className={quietActionClass}
          onClick={() => toast.success('Action completed successfully!')}
        >
          <Icons.circleCheck className='mr-2 h-4 w-4' />
          Success
        </Button>
        <Button
          variant='outline'
          className={quietActionClass}
          onClick={() => toast.error('Something went wrong.')}
        >
          <Icons.circleX className='mr-2 h-4 w-4' />
          Error
        </Button>
        <Button
          variant='outline'
          className={quietActionClass}
          onClick={() => toast.warning('Please review before continuing.')}
        >
          <Icons.warning className='mr-2 h-4 w-4' />
          Warning
        </Button>
        <Button
          variant='outline'
          className={quietActionClass}
          onClick={() => toast.info('Here is some useful information.')}
        >
          <Icons.info className='mr-2 h-4 w-4' />
          Info
        </Button>
        <Button
          variant='outline'
          className={quietActionClass}
          onClick={() =>
            toast.promise(new Promise((resolve) => setTimeout(resolve, 2000)), {
              loading: 'Loading...',
              success: 'Data loaded!',
              error: 'Failed to load.'
            })
          }
        >
          <Icons.spinner className='mr-2 h-4 w-4' />
          Promise
        </Button>
      </SurvaiPanelBody>
    </SurvaiPanel>
  );
}

export default function SheetFormDemo() {
  return (
    <div className='grid grid-cols-1 gap-3 md:grid-cols-2'>
      <SheetFormSection />
      <DialogFormSection />
      <ToastDemoSection />
    </div>
  );
}
